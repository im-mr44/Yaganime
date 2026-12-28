import type { ScraperModule } from "./baseModule";

export class ModuleRegistry {
  private modules = new Map<string, ScraperModule>();

  register(module: ScraperModule): void {
    this.modules.set(module.id, module);
  }

  get(id: string): ScraperModule | undefined {
    return this.modules.get(id);
  }

  listEnabled(): ScraperModule[] {
    return Array.from(this.modules.values()).filter((module) => module.enabled);
  }
}
