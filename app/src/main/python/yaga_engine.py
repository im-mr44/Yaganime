"""JSON bridge between the Android UI and the existing AnimeDL provider modules."""
import json
import traceback

PROVIDERS = ["allanime", "hianime", "animegg", "aniwave", "gogo", "animepahe", "aniworld", "animeworldind", "zangetsu", "tokyoinsider"]

def _dump(value):
    return json.dumps(value, ensure_ascii=False)

def sources():
    from anime_sources.base import SOURCE_NAMES
    return _dump([{"id": "all", "name": "All available sources"}] + [{"id": p, "name": SOURCE_NAMES.get(p, p)} for p in PROVIDERS])

def search(provider_id, query):
    if provider_id == "all":
        from concurrent.futures import ThreadPoolExecutor, as_completed
        def one(source_id):
            try:
                from anime_sources.base import get_provider
                p = get_provider(source_id)
                return [{"id": str(x.id), "title": x.title, "type": x.type, "provider": source_id} for x in p.search(query.strip())[:15]]
            except Exception:
                return []
        collected = []
        with ThreadPoolExecutor(max_workers=5) as pool:
            futures = [pool.submit(one, source_id) for source_id in PROVIDERS]
            for future in as_completed(futures):
                collected.extend(future.result())
        # De-duplicate identical titles while retaining source-specific IDs.
        seen = set(); unique = []
        for item in collected:
            key = item["title"].casefold()
            if (key, item["provider"]) not in seen:
                seen.add((key, item["provider"])); unique.append(item)
        return _dump({"items": unique[:80]})
    try:
        from anime_sources.base import get_provider
        p = get_provider(provider_id)
        return _dump({"items": [{"id": str(x.id), "title": x.title, "type": x.type, "provider": provider_id} for x in p.search(query.strip())[:30]]})
    except Exception as exc:
        return _dump({"error": str(exc), "items": []})

def episodes(provider_id, anime_id):
    try:
        from anime_sources.base import get_provider
        p = get_provider(provider_id)
        return _dump({"items": [{"number": str(x.number), "title": x.title or ("Episode " + str(x.number)), "url": x.url, "data_id": x.data_id} for x in p.episodes(anime_id)]})
    except Exception as exc:
        return _dump({"error": str(exc), "items": []})

def resolve(provider_id, episode_url):
    try:
        from anime_sources.base import get_provider
        p = get_provider(provider_id)
        if provider_id == "tokyoinsider":
            from urllib.parse import urlparse
            import re
            path = urlparse(episode_url).path
            match = re.search(r"^(.*?)/(?:episode|movie)/(\d+)$", path)
            if not match:
                raise ValueError("TokyoInsider episode URL could not be parsed")
            result = p.resolve(match.group(1), match.group(2), "1")
        else:
            try:
                result = p.resolve(episode_url)
            except TypeError:
                result = p.resolve(episode_url, "sub")
        streams = []
        for item in (getattr(result, "streams", None) or []):
            if isinstance(item, str):
                streams.append({"url": item, "quality": "auto", "headers": {}})
            elif isinstance(item, dict) and item.get("url"):
                streams.append({"url": item["url"], "quality": str(item.get("quality", "auto")), "headers": item.get("headers") or {}})
            else:
                url = getattr(item, "url", "")
                if url:
                    streams.append({"url": url, "quality": str(getattr(item, "quality", "auto")), "headers": getattr(item, "headers", {}) or {}})
        return _dump({"title": getattr(result, "title", "Anime"), "episode": str(getattr(result, "ep_num", "1")), "streams": streams, "subtitles": getattr(result, "subtitles", []) or []})
    except Exception as exc:
        return _dump({"error": str(exc), "trace": traceback.format_exc(limit=3), "streams": []})


def download_stream(url, headers_json, folder, filename):
    """Download a direct media file or a simple AES-128 MPEG-TS HLS playlist."""
    import os
    import re
    import time
    from urllib.parse import urljoin
    import requests
    headers = json.loads(headers_json or "{}")
    headers.setdefault("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36")
    os.makedirs(folder, exist_ok=True)
    clean = re.sub(r"[^A-Za-z0-9._ -]", "_", filename).strip() or "episode"
    session = requests.Session()
    session.headers.update(headers)
    target = os.path.join(folder, clean)
    try:
        response = session.get(url, timeout=(12, 45), stream=True)
        response.raise_for_status()
        ctype = response.headers.get("Content-Type", "").lower()
        iterator = response.iter_content(1024 * 256)
        first = next(iterator, b"")
        if ".m3u8" not in url.lower() and "mpegurl" not in ctype and not first.lstrip().startswith(b"#EXTM3U"):
            ext = ".mp4"
            if "matroska" in ctype: ext = ".mkv"
            with open(target + ext, "wb") as out:
                if first: out.write(first)
                for chunk in iterator:
                    if chunk: out.write(chunk)
            return _dump({"path": target + ext})
        playlist = first.decode("utf-8", "replace")
        for chunk in iterator:
            if chunk: playlist += chunk.decode("utf-8", "replace")
        base = url
        variants = []
        lines = [x.strip() for x in playlist.splitlines() if x.strip()]
        for i, line in enumerate(lines):
            if line.startswith("#EXT-X-STREAM-INF") and i + 1 < len(lines):
                m = re.search(r"BANDWIDTH=(\d+)", line)
                variants.append((int(m.group(1)) if m else 0, urljoin(base, lines[i+1])))
        if variants:
            master_url = max(variants)[1]
            response = session.get(master_url, timeout=(12, 45)); response.raise_for_status()
            playlist = response.text; base = master_url
            lines = [x.strip() for x in playlist.splitlines() if x.strip()]
        key = None; iv = None; init_segment = None; segments = []
        sequence = 0
        for line in lines:
            if line.startswith("#EXT-X-MEDIA-SEQUENCE"):
                try: sequence = int(line.split(":",1)[1])
                except Exception: pass
            elif line.startswith("#EXT-X-KEY"):
                method = re.search(r"METHOD=([^,]+)", line)
                if method and method.group(1) != "NONE":
                    if method.group(1) != "AES-128": raise RuntimeError("This HLS stream uses unsupported encryption: " + method.group(1))
                    uri = re.search(r'URI="([^"]+)"', line)
                    if not uri: raise RuntimeError("HLS encryption key URL is missing")
                    key_resp = session.get(urljoin(base, uri.group(1)), timeout=20); key_resp.raise_for_status(); key = key_resp.content
                    iv_match = re.search(r"IV=0x([0-9a-fA-F]+)", line)
                    iv = bytes.fromhex(iv_match.group(1).zfill(32)) if iv_match else None
            elif line.startswith("#EXT-X-MAP"):
                uri = re.search(r'URI="([^"]+)"', line)
                if uri: init_segment = urljoin(base, uri.group(1))
            elif not line.startswith("#"):
                segments.append(urljoin(base, line))
        if not segments: raise RuntimeError("No media segments found in HLS playlist")
        from Crypto.Cipher import AES
        import struct
        with open(target + ".ts", "wb") as out:
            if init_segment:
                r = session.get(init_segment, timeout=30); r.raise_for_status(); out.write(r.content)
            for index, segment in enumerate(segments):
                last = None
                for attempt in range(3):
                    try:
                        r = session.get(segment, timeout=(12, 45)); r.raise_for_status(); data = r.content
                        if key:
                            seg_iv = iv if iv is not None else (sequence + index).to_bytes(16, "big")
                            data = AES.new(key, AES.MODE_CBC, seg_iv).decrypt(data)
                            if data:
                                pad = data[-1]
                                if 1 <= pad <= 16 and data.endswith(bytes([pad]) * pad): data = data[:-pad]
                        out.write(data); last = None; break
                    except Exception as exc:
                        last = exc; time.sleep(0.5 * (attempt + 1))
                if last: raise RuntimeError("Segment " + str(index+1) + " failed: " + str(last))
        return _dump({"path": target + ".ts", "segments": len(segments)})
    except Exception as exc:
        return _dump({"error": str(exc)})
