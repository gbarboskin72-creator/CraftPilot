export type Page = "overview" | "files" | "plugins" | "core" | "settings";

export type Settings = {
  name: string;
  motd: string;
  path: string;
  minecraftVersion: string;
  core: string;
  ram: number;
  maxPlayers: number;
  autoRestart: boolean;
  openConsole: boolean;
  javaPath: string;
  jvmArgs: string;
};

export type FileEntry = { name: string; path: string; directory: boolean; size: number };
export type PaperVersion = { version: string; build: string; channel: string; java: number; date: string };
export type Plugin = {
  id: string;
  slug: string;
  title: string;
  description: string;
  author: string;
  downloads: number;
  icon_url?: string;
  latest_version?: string;
  installed?: boolean;
  filename?: string;
};

export const defaultSettings: Settings = {
  name: "Survival World",
  motd: "Добро пожаловать на сервер!",
  path: "",
  minecraftVersion: "1.21.4",
  core: "paper",
  ram: 4,
  maxPlayers: 20,
  autoRestart: false,
  openConsole: true,
  javaPath: "java",
  jvmArgs: "",
};
