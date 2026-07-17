import { invoke } from "@tauri-apps/api/core";
import type { FileEntry, PaperVersion, Plugin, Settings } from "./types";

const isTauri = () => "__TAURI_INTERNALS__" in window;

export async function call<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isTauri()) throw new Error("Системные функции доступны в настольном приложении (npm run tauri dev)");
  return invoke<T>(command, args);
}

export const api = {
  defaultProjectPath: () => call<string>("default_project_path"),
  initProject: (settings: Settings) => call<void>("init_project", { settings }),
  saveSettings: (settings: Settings) => call<void>("save_settings", { settings }),
  listFiles: (root: string, relative = "") => call<FileEntry[]>("list_files", { root, relative }),
  readFile: (root: string, relative: string) => call<string>("read_text_file", { root, relative }),
  writeFile: (root: string, relative: string, content: string) => call<void>("write_text_file", { root, relative, content }),
  deleteEntry: (root: string, relative: string) => call<void>("delete_entry", { root, relative }),
  createBackup: (root: string) => call<string>("create_backup", { root }),
  eulaAccepted: (root: string) => call<boolean>("eula_accepted", { root }),
  acceptEula: (root: string) => call<void>("accept_eula", { root }),
  paperGameVersions: () => call<string[]>("paper_game_versions"),
  paperVersions: (gameVersion: string) => call<PaperVersion[]>("paper_versions", { gameVersion }),
  installPaper: (root: string, version: string) => call<string>("install_paper", { root, version }),
  coreVersions: (core: string, gameVersion: string) => call<PaperVersion[]>("core_versions", { core, gameVersion }),
  installCore: (root: string, core: string, version: string, javaPath: string) => call<string>("install_core", { root, core, version, javaPath }),
  searchPlugins: (root: string, query: string, gameVersion: string, loader: string) => call<Plugin[]>("search_plugins", { root, query, gameVersion, loader }),
  installedPlugins: (root: string) => call<Plugin[]>("installed_plugins", { root }),
  installPlugin: (root: string, projectId: string, gameVersion: string, loader: string) => call<string>("install_plugin", { root, projectId, gameVersion, loader }),
  removePlugin: (root: string, filename: string) => call<void>("remove_plugin", { root, filename }),
  startServer: (settings: Settings) => call<void>("start_server", { settings }),
  stopServer: () => call<void>("stop_server"),
  sendCommand: (command: string) => call<void>("send_server_command", { command }),
};
