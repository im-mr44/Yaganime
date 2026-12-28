export interface DemoEpisode {
  id: string;
  title: string;
  targetUrl: string;
}

export interface DemoTitle {
  id: string;
  title: string;
  description: string;
  episodes: DemoEpisode[];
}

export const mockCatalog: DemoTitle[] = [
  {
    id: "demo-series",
    title: "Yaga Demo Series",
    description:
      "Placeholder catalog content for testing navigation and the local Bridge. No real titles or streams are included.",
    episodes: [
      {
        id: "demo-episode-1",
        title: "Placeholder Episode 1",
        targetUrl: "https://example.invalid/watch/demo-episode-1",
      },
    ],
  },
];
