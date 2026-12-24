import json
import unittest

import yaga_engine
from anime_sources.base import get_provider


class EngineBridgeTests(unittest.TestCase):
    def test_source_list_contains_all_and_provider_entries(self):
        sources = json.loads(yaga_engine.sources())
        self.assertEqual(sources[0]["id"], "all")
        self.assertEqual(len(sources) - 1, len(yaga_engine.PROVIDERS))

    def test_all_registered_providers_can_be_instantiated(self):
        for provider_id in yaga_engine.PROVIDERS:
            with self.subTest(provider=provider_id):
                self.assertIsNotNone(get_provider(provider_id))

    def test_search_returns_json_error_shape_for_unknown_provider(self):
        result = json.loads(yaga_engine.search("not-a-provider", "naruto"))
        self.assertIn("items", result)
        self.assertIn("error", result)
        self.assertEqual(result["items"], [])


if __name__ == "__main__":
    unittest.main()
