export interface MockStream {
  url: string;
  quality: string;
}

export async function resolveMock(_targetUrl: string): Promise<MockStream[]> {
  return [
    {
      url: "https://example.invalid/mock-placeholder.m3u8",
      quality: "Mock placeholder",
    },
  ];
}
