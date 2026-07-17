import { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import {
  Activity, Box, Check, ChevronDown, ChevronRight, Circle, CircleHelp, Cpu,
  Download, ExternalLink, File, FileCode2, Files, Folder, FolderOpen, Gauge,
  HardDrive, MemoryStick, MoreHorizontal, Package, Play, Plus, Puzzle, RefreshCw,
  RotateCcw, Save, Search, Send, Server, Settings as SettingsIcon, Square,
  Terminal, Trash2, Users, X,
} from "lucide-react";
import { api } from "./api";
import { defaultSettings, type FileEntry, type Page, type PaperVersion, type Plugin, type Settings } from "./types";

const nav: { id: Page; label: string; icon: typeof Box }[] = [
  { id: "overview", label: "Обзор", icon: Activity },
  { id: "files", label: "Файлы", icon: Files },
  { id: "plugins", label: "Плагины", icon: Puzzle },
  { id: "core", label: "Ядро", icon: Box },
  { id: "settings", label: "Настройки", icon: SettingsIcon },
];

function messageOf(error: unknown) { return error instanceof Error ? error.message : String(error); }
function compact(n: number) { return Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 1 }).format(n); }
function javaFor(version: string) {
  const minor = Number(version.split(".")[1] || 21);
  return minor >= 20 ? 21 : minor >= 17 ? 17 : 8;
}

type DownloadProgress = { label: string; received: number; total?: number; done: boolean };

export default function App() {
  const [page, setPage] = useState<Page>("overview");
  const [settings, setSettings] = useState<Settings>(() => ({ ...defaultSettings, ...JSON.parse(localStorage.getItem("craftpilot.settings") || "{}") }));
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [download, setDownload] = useState<DownloadProgress>();

  useEffect(() => {
    if (settings.path) return;
    api.defaultProjectPath().then(path => setSettings(s => ({ ...s, path }))).catch(() => {});
  }, [settings.path]);

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;
    const cleanups: (() => void)[] = [];
    listen<string>("server-log", e => setLogs(x => [...x.slice(-499), e.payload])).then(fn => cleanups.push(fn));
    listen<boolean>("server-status", e => { setRunning(e.payload); setBusy(false); }).then(fn => cleanups.push(fn));
    listen<DownloadProgress>("download-progress", e => setDownload(e.payload.done ? undefined : e.payload)).then(fn => cleanups.push(fn));
    return () => cleanups.forEach(fn => fn());
  }, []);

  function persist(next: Settings) {
    setSettings(next);
    localStorage.setItem("craftpilot.settings", JSON.stringify(next));
    if (next.path) api.saveSettings(next).catch(() => {});
  }

  async function chooseProject() {
    const path = await open({ directory: true, multiple: false, title: "Выберите папку сервера" });
    if (!path) return;
    const next = { ...settings, path, name: path.split(/[\\/]/).pop() || settings.name };
    persist(next);
    await api.initProject(next);
    setNotice("Проект готов");
  }

  async function toggleServer() {
    setBusy(true); setNotice("");
    try {
      if (running) await api.stopServer();
      else {
        await api.initProject(settings);
        await api.startServer(settings);
      }
    } catch (e) { setBusy(false); setNotice(messageOf(e)); }
  }

  return <div className={`app-shell ${navigator.platform.startsWith("Mac") ? "macos" : ""}`}>
    <Sidebar page={page} setPage={setPage} settings={settings} running={running} chooseProject={chooseProject} />
    <div className="workspace">
      <Header settings={settings} running={running} busy={busy} toggleServer={toggleServer} openProject={() => openPath(settings.path).catch(e => setNotice(messageOf(e)))} openHelp={() => openUrl("https://docs.papermc.io/paper/getting-started/").catch(e => setNotice(messageOf(e)))} />
      {download && <GlobalProgress progress={download} />}
      <main>
        {page === "overview" && <Overview settings={settings} running={running} persist={persist} go={setPage} accept={async () => { await api.acceptEula(settings.path); setNotice("EULA принята"); }} />}
        {page === "files" && <FileManager settings={settings} />}
        {page === "plugins" && <PluginsPage settings={settings} />}
        {page === "core" && <CorePage settings={settings} persist={persist} />}
        {page === "settings" && <SettingsPage settings={settings} persist={persist} chooseProject={chooseProject} />}
      </main>
    </div>
    <ConsolePanel logs={logs} running={running} />
    {notice && <div className="toast" onClick={() => setNotice("")}>{notice}<X size={14} /></div>}
  </div>;
}

function Sidebar({ page, setPage, settings, running, chooseProject }: { page: Page; setPage: (p: Page) => void; settings: Settings; running: boolean; chooseProject: () => void }) {
  return <aside className="sidebar">
    <div className="traffic"><i /><i /><i /></div>
    <div className="brand"><Box /> <b>CraftPilot</b></div>
    <small className="eyebrow">ПРОЕКТ</small>
    <button className="project-select" onClick={chooseProject}><span className="project-cube"><Box size={18} /></span><span>{settings.name}</span><ChevronDown size={15} /></button>
    <nav>{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)}><Icon size={20} /><span>{item.label}</span></button>; })}</nav>
    <div className="server-mini"><span className={running ? "dot online" : "dot"} /><div><b>{running ? "Онлайн" : "Офлайн"}</b><small>{running ? "Сервер запущен" : "Сервер остановлен"}</small></div></div>
  </aside>;
}

function Header({ settings, running, busy, toggleServer, openProject, openHelp }: { settings: Settings; running: boolean; busy: boolean; toggleServer: () => void; openProject: () => void; openHelp: () => void }) {
  return <header><div className="breadcrumbs">Проекты <ChevronRight size={14} /> <span>{settings.name}</span></div><div className="header-actions"><button className={running ? "danger" : "primary"} onClick={toggleServer} disabled={busy}>{running ? <Square size={15} /> : <Play size={16} fill="currentColor" />}{busy ? "Подождите…" : running ? "Остановить" : "Запустить"}</button><button className="icon-button" title="Открыть папку проекта" onClick={openProject}><Folder size={19} /></button><button className="icon-button" title="Справка" onClick={openHelp}><CircleHelp size={19} /></button></div></header>;
}

function GlobalProgress({ progress }: { progress: DownloadProgress }) {
  const percent = progress.total ? Math.min(100, progress.received / progress.total * 100) : undefined;
  return <div className={`global-progress ${percent === undefined ? "indeterminate" : ""}`} role="progressbar" aria-label={progress.label} aria-valuenow={percent === undefined ? undefined : Math.round(percent)}><span style={percent === undefined ? undefined : { width: `${percent}%` }} /><small>{progress.label}{percent === undefined ? "" : ` · ${Math.round(percent)}%`}</small></div>;
}

function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) { return <div className="page-title"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>; }

function Overview({ settings, running, persist, go, accept }: { settings: Settings; running: boolean; persist: (s: Settings) => void; go: (p: Page) => void; accept: () => Promise<void> }) {
  const [eula, setEula] = useState<boolean | null>(null);
  useEffect(() => { setEula(null); if (settings.path) api.eulaAccepted(settings.path).then(setEula).catch(() => setEula(false)); }, [settings.path]);
  return <div className="page overview"><div className="overview-heading"><PageTitle title={settings.name} subtitle="localhost:25565" /><span className="status-pill"><span className={running ? "dot online" : "dot"} />{running ? "Работает" : "Остановлен"}</span></div>
    {eula === false && <div className="notice"><CircleHelp size={19} /><span>Для первого запуска примите лицензионное соглашение Minecraft EULA.</span><button onClick={() => accept().then(() => setEula(true)).catch(() => {})}>Принять</button></div>}
    <div className="summary-row">
      <Summary icon={Box} label="Ядро" value={`${settings.core[0].toUpperCase()}${settings.core.slice(1)} ${settings.minecraftVersion}`} action="Сменить" onClick={() => go("core")} />
      <Summary icon={MemoryStick} label="RAM" value={`${settings.ram} GB`} action="Изменить" onClick={() => go("settings")} />
      <Summary icon={Users} label="Игроки" value={`0 / ${settings.maxPlayers}`} action="Изменить" onClick={() => go("settings")} />
      <Summary icon={Gauge} label="Порт" value="25565" action="Настроить" onClick={() => go("settings")} />
    </div>
    <div className="overview-grid"><section className="panel activity-panel"><h2>Активность</h2><div className="legend"><span><i className="green" />CPU</span><span><i />RAM</span></div><div className="chart"><span>100%</span><span>50%</span><span>0%</span><svg viewBox="0 0 600 140" preserveAspectRatio="none"><path d="M0 132 L600 132"/><path className="ram" d="M0 126 L600 126"/></svg></div><div className="metrics"><div><small>CPU</small><b>{running ? "1.2%" : "0%"}</b></div><div><small>RAM</small><b>{running ? `0.8 / ${settings.ram} GB` : `0 / ${settings.ram} GB`}</b></div></div></section>
      <section className="panel quick"><h2>Быстрые действия</h2><button onClick={() => go("files")}><FileCode2 />Открыть файлы<ChevronRight /></button><button onClick={() => go("plugins")}><Puzzle />Установить плагин<ChevronRight /></button><button onClick={() => go("core")}><RefreshCw />Сменить ядро<ChevronRight /></button></section></div>
    <section className="recent"><h2>Последние файлы</h2><div className="table-head"><span>Имя</span><span>Размер</span><span>Изменено</span></div>{["server.properties", "eula.txt", "plugins"].map((f, i) => <button key={f} onClick={() => go("files")}><span>{i === 2 ? <Folder size={18}/> : <File size={18}/>} {f}</span><span>{i === 0 ? "2.1 KB" : i === 1 ? "9 B" : "Папка"}</span><span>сегодня</span><MoreHorizontal size={17}/></button>)}</section>
  </div>;
}

function Summary({ icon: Icon, label, value, action, onClick }: { icon: typeof Box; label: string; value: string; action: string; onClick: () => void }) { return <div className="summary"><Icon /><div><small>{label}</small><b>{value}</b><button onClick={onClick}>{action}</button></div></div>; }

function FileManager({ settings }: { settings: Settings }) {
  const [files, setFiles] = useState<FileEntry[]>([]); const [directory, setDirectory] = useState(""); const [selected, setSelected] = useState("server.properties"); const [content, setContent] = useState(""); const [saved, setSaved] = useState(true); const [error, setError] = useState(""); const [query, setQuery] = useState("");
  const refresh = () => { if (settings.path) api.listFiles(settings.path, directory).then(x => { setFiles(x); setError(""); }).catch(e => setError(messageOf(e))); };
  useEffect(() => { if (!settings.path) return; api.initProject(settings).then(() => api.listFiles(settings.path, directory)).then(x => { setFiles(x); setError(""); }).catch(e => setError(messageOf(e))); }, [settings.path, directory]);
  useEffect(() => { if (!settings.path || !selected) return; setError(""); api.readFile(settings.path, selected).then(x => { setContent(x); setSaved(true); }).catch(e => setError(messageOf(e))); }, [selected, settings.path]);
  async function save() { try { await api.writeFile(settings.path, selected, content); setSaved(true); } catch (e) { setError(messageOf(e)); } }
  async function remove() { if (!selected || !window.confirm(`Переместить ${selected} в Корзину?`)) return; try { await api.deleteEntry(settings.path, selected); setSelected(""); setContent(""); await refresh(); } catch (e) { setError(messageOf(e)); } }
  async function createFile() { const name = window.prompt("Имя нового файла"); if (!name || name.includes("/") || name.includes("\\")) return; const path = directory ? `${directory}/${name}` : name; try { await api.writeFile(settings.path, path, ""); setSelected(path); refresh(); } catch (e) { setError(messageOf(e)); } }
  const visible = files.filter(f => f.name.toLowerCase().includes(query.toLowerCase()));
  return <div className="files-page"><div className="files-heading"><PageTitle title="Файлы" subtitle={`/${directory}${selected ? ` · ${selected}` : ""}`} /></div><div className="file-workspace"><aside className="file-tree"><div className="search"><Search /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Поиск в папке" /></div><div className="tree-tools"><button title="Создать файл" onClick={createFile}><Plus /></button><button title="На уровень выше" disabled={!directory} onClick={() => setDirectory(directory.split("/").slice(0, -1).join("/"))}><FolderOpen /></button><button title="Обновить" onClick={refresh}><RefreshCw /></button></div>{directory && <button className="folder-up" onClick={() => setDirectory(directory.split("/").slice(0, -1).join("/"))}><FolderOpen/><span>..</span></button>}{visible.length ? visible.map(f => <button key={f.path} className={selected === f.path ? "selected" : ""} onClick={() => f.directory ? setDirectory(f.path) : setSelected(f.path)}>{f.directory ? <Folder /> : <FileCode2 />}<span>{f.name}</span></button>) : <div className="empty">Папка пуста</div>}</aside>
    <section className="editor"><div className="tabs"><button className="selected">{selected || "Файл не выбран"}<X /></button><button onClick={remove} disabled={!selected} className="delete-button"><Trash2 />Удалить</button><button onClick={save} disabled={!selected} className="save-button"><Save />Сохранить</button></div><div className="code-wrap"><div className="line-numbers">{content.split("\n").map((_, i) => <span key={i}>{i + 1}</span>)}</div><textarea disabled={!selected} value={content} spellCheck={false} onChange={e => { setContent(e.target.value); setSaved(false); }} onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); save(); } }} /></div><div className="editor-status"><span className={error ? "error" : ""}>{error || <><Check />{saved ? "Сохранено" : "Есть изменения"}</>}</span><span>UTF-8 &nbsp;&nbsp; LF</span></div></section></div></div>;
}

function PluginsPage({ settings }: { settings: Settings }) {
  const [tab, setTab] = useState<"catalog" | "installed">("catalog"); const [query, setQuery] = useState(""); const [plugins, setPlugins] = useState<Plugin[]>([]); const [installed, setInstalled] = useState<Plugin[]>([]); const [selected, setSelected] = useState<Plugin>(); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  const loader = settings.core;
  async function loadInstalled(select = false) { try { const x = await api.installedPlugins(settings.path); setInstalled(x); if (select) setSelected(x[0]); } catch (e) { setError(messageOf(e)); } }
  async function search() { setLoading(true); setError(""); try { const x = await api.searchPlugins(settings.path, query, settings.minecraftVersion, loader); setPlugins(x); if (tab === "catalog") setSelected(x[0]); } catch (e) { setError(messageOf(e)); } finally { setLoading(false); } }
  useEffect(() => { search(); loadInstalled(); }, [settings.path, settings.minecraftVersion, settings.core]);
  async function install(p: Plugin) { setLoading(true); try { const name = await api.installPlugin(settings.path, p.id, settings.minecraftVersion, loader); setPlugins(x => x.map(v => v.id === p.id ? { ...v, installed: true, filename: name } : v)); await loadInstalled(); setError(`Установлен ${name}`); } catch (e) { setError(messageOf(e)); } finally { setLoading(false); } }
  async function uninstall(p: Plugin) { if (!p.filename || !window.confirm(`Переместить ${p.filename} в Корзину?`)) return; setLoading(true); try { await api.removePlugin(settings.path, p.filename); await Promise.all([loadInstalled(tab === "installed"), search()]); setError(`Удалён ${p.filename}`); } catch (e) { setError(messageOf(e)); } finally { setLoading(false); } }
  const shown = tab === "installed" ? installed : plugins;
  return <div className="page plugins-page"><PageTitle title="Плагины" subtitle={`Совместимые с ${settings.core} ${settings.minecraftVersion}`} /><div className="segment"><button className={tab === "catalog" ? "active" : ""} onClick={() => { setTab("catalog"); setSelected(plugins[0]); }}>Каталог</button><button className={tab === "installed" ? "active" : ""} onClick={() => { setTab("installed"); loadInstalled(true); }}>Установленные ({installed.length})</button></div><div className="plugin-layout"><section><div className="plugin-tools"><div className="search"><Search/><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === "Enter" && search()} placeholder="Найти плагин" /></div><button onClick={search}>{loading ? "Загрузка…" : "Найти"}</button><span>Версия: {settings.minecraftVersion}</span></div>{error && <div className={error.startsWith("Установлен") ? "success-line" : "error-line"}>{error}</div>}<div className="plugin-list">{shown.map(p => <button className={`plugin-row ${selected?.id === p.id ? "selected" : ""}`} key={p.id} onClick={() => setSelected(p)}>{p.icon_url ? <img src={p.icon_url} /> : <Package />}<span className="plugin-copy"><b>{p.title}</b><small>{p.description}</small>{p.author && <em>{p.author} · {compact(p.downloads)} загрузок</em>}</span>{p.installed ? <span className="installed"><Check/>Установлен</span> : <span className="install" onClick={e => { e.stopPropagation(); install(p); }}>Установить</span>}</button>)}{!shown.length && <div className="empty">{tab === "installed" ? "В папке plugins нет JAR-файлов" : "Плагины не найдены"}</div>}</div></section>
    <aside className="plugin-detail">{selected ? <>{selected.icon_url ? <img src={selected.icon_url}/> : <Package/>}<h2>{selected.title}</h2><p>{selected.description}</p><dl><dt>Совместимость</dt><dd>{settings.minecraftVersion} · {loader}</dd>{selected.filename && <><dt>Файл</dt><dd>{selected.filename}</dd></>}</dl>{selected.slug && <button className="link" onClick={() => openUrl(`https://modrinth.com/plugin/${selected.slug}`)}><ExternalLink/>Открыть страницу</button>}<button className={selected.installed ? "danger wide" : "primary wide"} disabled={loading} onClick={() => selected.installed ? uninstall(selected) : install(selected)}>{selected.installed ? "Удалить из проекта" : "Установить"}</button></> : <div className="empty">Выберите плагин</div>}</aside></div></div>;
}

const cores = [
  { id: "paper", name: "Paper", description: "Высокая производительность и богатая экосистема плагинов.", badge: "Рекомендуется" },
  { id: "purpur", name: "Purpur", description: "Paper с дополнительными настройками игрового процесса.", badge: "Плагины" },
  { id: "fabric", name: "Fabric", description: "Лёгкая модифицируемая платформа.", badge: "Моды" },
  { id: "forge", name: "Forge", description: "Классическая платформа для крупных модов.", badge: "Моды" },
  { id: "vanilla", name: "Vanilla", description: "Официальный сервер без изменений.", badge: "Официальное" },
];

function CorePage({ settings, persist }: { settings: Settings; persist: (s: Settings) => void }) {
  const [gameVersions, setGameVersions] = useState<string[]>([]); const [versions, setVersions] = useState<PaperVersion[]>([]); const [chosen, setChosen] = useState(settings.minecraftVersion); const [loading, setLoading] = useState(false); const [versionsLoading, setVersionsLoading] = useState(false); const [error, setError] = useState("");
  const loadVersions = () => { setVersionsLoading(true); setError(""); api.coreVersions(settings.core, chosen).then(setVersions).catch(e => { setVersions([]); setError(messageOf(e)); }).finally(() => setVersionsLoading(false)); };
  useEffect(() => { setChosen(settings.minecraftVersion); }, [settings.minecraftVersion]);
  useEffect(() => { api.paperGameVersions().then(x => setGameVersions(x.sort((a, b) => b.localeCompare(a, undefined, { numeric: true })))).catch(e => setError(messageOf(e))); }, []);
  useEffect(loadVersions, [settings.core, chosen]);
  async function install() { setLoading(true); setError(""); try { const name = await api.installCore(settings.path, settings.core, chosen, settings.javaPath); persist({ ...settings, minecraftVersion: chosen }); setError(`Установлен ${name}`); } catch (e) { setError(messageOf(e)); } finally { setLoading(false); } }
  return <div className="page core-page"><PageTitle title="Ядро сервера" subtitle="Выберите программное обеспечение и версию" /><div className="current-core"><Box/>Сейчас: <b>{settings.core} {settings.minecraftVersion}</b><button onClick={loadVersions}><RefreshCw/>Проверить обновления</button></div><div className="core-layout"><section className="core-list"><h2>Тип ядра</h2>{cores.map(c => <button key={c.id} className={settings.core === c.id ? "selected" : ""} onClick={() => persist({ ...settings, core: c.id })}><Circle/><b>{c.name}</b><em>{c.badge}</em><span className="core-help" title={c.description} aria-label={c.description}><CircleHelp/></span></button>)}<div className="warning">⚠ Смена ядра может повлиять на совместимость плагинов.</div></section><section className="versions"><div className="core-product"><Box/><div><h2>{cores.find(c => c.id === settings.core)?.name} · Minecraft {chosen}</h2><p>{cores.find(c => c.id === settings.core)?.description}</p></div><label className="version-picker"><span>Версия Minecraft</span><select value={chosen} disabled={!gameVersions.length} onChange={e => { setChosen(e.target.value); persist({ ...settings, minecraftVersion: e.target.value }); }}>{gameVersions.map(version => <option key={version}>{version}</option>)}</select></label></div>{error && <div className={error.startsWith("Установлен") ? "success-line" : "error-line"}>{error}</div>}<div className="version-head"><span>Версия Minecraft</span><span>Сборка ядра</span><span>Java</span><span>Канал</span></div>{versions.map((v, i) => <button className={chosen === v.version ? "selected" : ""} key={`${v.version}-${v.build}`} onClick={() => setChosen(v.version)}><Circle/><b>{v.version}</b><span>#{v.build}</span><span>{v.java || javaFor(v.version)}+</span><span>{i === 0 ? "Последняя" : v.channel}</span></button>)}{versionsLoading && <div className="empty">Поиск сборок для Minecraft {chosen}…</div>}{!versionsLoading && !versions.length && !error && <div className="empty">Нет сборок {settings.core} для Minecraft {chosen}</div>}<div className="download-bar"><span><Download/>Будет загружен {settings.core} для Minecraft {chosen}</span><button className="primary" disabled={loading || !versions.length} onClick={install}>{loading ? "Загрузка…" : "Скачать и выбрать"}</button></div></section></div></div>;
}

function SettingsPage({ settings, persist, chooseProject }: { settings: Settings; persist: (s: Settings) => void; chooseProject: () => void }) {
  const [tab, setTab] = useState("Основные"); const [backup, setBackup] = useState(""); const [draft, setDraft] = useState(settings); useEffect(() => setDraft(settings), [settings]); const update = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft(x => ({ ...x, [key]: value }));
  const tabs = ["Основные", "Игровой процесс", "Сеть", "Резервные копии", "Дополнительно"];
  return <div className="page settings-page"><PageTitle title="Настройки" subtitle="Параметры сервера"/><div className="settings-tabs">{tabs.map(x => <button type="button" key={x} className={tab === x ? "active" : ""} onClick={() => setTab(x)}>{x}</button>)}</div><div className="settings-layout"><form onSubmit={e => { e.preventDefault(); persist(draft); }}>
    {tab === "Основные" && <><SettingsSection title="Сервер"><Field label="Название"><input value={draft.name} onChange={e => update("name", e.target.value)}/></Field><Field label="Папка сервера"><div className="input-action"><input value={draft.path} readOnly/><button type="button" onClick={chooseProject}>Выбрать</button></div></Field></SettingsSection><SettingsSection title="Ресурсы"><Field label="Память (RAM)"><div className="range"><span>1 GB</span><input type="range" min="1" max="16" value={draft.ram} onChange={e => update("ram", Number(e.target.value))}/><b>{draft.ram} GB</b><span>16 GB</span></div></Field></SettingsSection></>}
    {tab === "Игровой процесс" && <SettingsSection title="Игровой процесс"><Field label="Описание (MOTD)"><input value={draft.motd} onChange={e => update("motd", e.target.value)}/></Field><Field label="Лимит игроков"><input className="short" type="number" min="1" max="1000" value={draft.maxPlayers} onChange={e => update("maxPlayers", Number(e.target.value))}/></Field></SettingsSection>}
    {tab === "Сеть" && <SettingsSection title="Сеть"><Field label="Адрес"><input value="localhost" readOnly/></Field><Field label="Порт"><input className="short" value="25565" readOnly/></Field><p className="settings-note">Расширенные сетевые параметры доступны в файле server.properties.</p></SettingsSection>}
    {tab === "Резервные копии" && <SettingsSection title="Резервные копии"><p className="settings-note">Архив включает весь сервер, кроме служебной папки CraftPilot.</p><button type="button" className="backup-button" onClick={() => { setBackup("Создание копии…"); api.createBackup(settings.path).then(path => setBackup(`Создано: ${path}`)).catch(e => setBackup(messageOf(e))); }}>Создать резервную копию</button>{backup && <p className="settings-note">{backup}</p>}</SettingsSection>}
    {tab === "Дополнительно" && <SettingsSection title="Запуск"><Field label="Java"><input value={draft.javaPath} onChange={e => update("javaPath", e.target.value)} placeholder="Автоматически"/></Field><Field label="Аргументы JVM"><input value={draft.jvmArgs} onChange={e => update("jvmArgs", e.target.value)} placeholder="Например: -XX:+UseG1GC"/></Field><Field label="Перезапускать после сбоя"><Toggle checked={draft.autoRestart} onChange={x => update("autoRestart", x)}/></Field></SettingsSection>}
    <div className="form-actions"><span><Check/>Настройки хранятся в проекте</span><button type="button" onClick={() => setDraft(settings)}><RotateCcw/>Сбросить</button><button className="primary" type="submit"><Save/>Сохранить</button></div></form></div></div>;
}

function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) { return <section className="settings-section"><h2>{title}</h2>{children}</section>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="field"><span>{label}</span>{children}</label>; }
function Toggle({ checked, onChange }: { checked: boolean; onChange: (x: boolean) => void }) { return <button type="button" className={`toggle ${checked ? "on" : ""}`} onClick={() => onChange(!checked)}><i/></button>; }

function ConsolePanel({ logs, running }: { logs: string[]; running: boolean }) {
  const [command, setCommand] = useState(""); const end = useRef<HTMLDivElement>(null); useEffect(() => { end.current?.scrollIntoView(); }, [logs]);
  async function send() { if (!command.trim()) return; await api.sendCommand(command); setCommand(""); }
  return <aside className="console-panel"><div className="console-head"><span><Terminal/>Консоль <i className={running ? "online" : ""}/></span></div><div className="logs">{logs.length ? logs.map((line, i) => <div key={i}>{line}</div>) : <div className="console-empty"><Server/><b>Сервер остановлен</b><span>После запуска здесь появится вывод Java.</span></div>}<div ref={end}/></div><div className="command"><input disabled={!running} value={command} onChange={e => setCommand(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} placeholder="Введите команду…"/><button onClick={send} disabled={!running}><Send/></button></div></aside>;
}
