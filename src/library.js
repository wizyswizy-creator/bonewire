// Keeps animations, snapshots, poses and small settings in the browser's own database.
(function () {
const m = globalThis.Bonewire;
// "autosave" is from older versions, which kept only one animation.
const STORES = ["autosave", "projects", "cards", "snapshots", "poses", "clips", "board"];
const AUTO_KEPT = 10;
function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("bonewire", 3);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error("Bonewire is open somewhere else"));
  });
}
// Runs use(store, store...) in one go: either all of it is saved or none of it.
async function run(names, mode, use) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(names, mode), r = use(...names.map((n) => t.objectStore(n)));
      t.oncomplete = () => resolve(r && "result" in r ? r.result : r);
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally { db.close(); }
}

// A small picture of the first frame that shows something.
function thumbnail(project, width = 240) {
  const full = m.makeCanvas(project.width, project.height), k = width / project.width, small = m.makeCanvas(width, project.height * k);
  const f = Math.max(0, Array.from({ length: Math.min(200, project.frameCount) }, (_, i) => i).find((i) => project.layers.some((l) => l.visible && m.drawingAt(l, i))) ?? 0);
  m.renderFrame(full.getContext("2d"), project, f, "#ffffff");
  small.getContext("2d").drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL("image/jpeg", 0.8);
}
const cardOf = (p) => ({ id: p.id, name: p.name || "Untitled animation", updated: Date.now(), thumb: thumbnail(p), frames: p.frameCount, fps: p.fps, width: p.width, height: p.height });

const saveProject = (project) => run(["projects", "cards"], "readwrite", (a, b) => { a.put(project, project.id); b.put(cardOf(project), project.id); });
const loadProject = async (id) => { const p = await run(["projects"], "readonly", (s) => s.get(id)); return p ? m.checkProject(m.upgrade(p)) : null; };
const cards = async () => (await run(["cards"], "readonly", (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
async function deleteProject(id) {
  const mine = await snapshots(id);
  return run(["projects", "cards", "snapshots"], "readwrite", (a, b, c) => { a.delete(id); b.delete(id); for (const s of mine) c.delete(s.id); });
}
async function copyProject(id) {
  const p = await loadProject(id), next = { ...p, id: m.newId(), name: (p.name || "Untitled animation").slice(0, 52) + " copy" };
  await saveProject(next);
  return next;
}
// The single animation of older versions becomes the first one in the list.
async function adoptOld() {
  const old = await run(["autosave"], "readonly", (s) => s.get("current"));
  if (!old) return null;
  const p = m.checkProject(m.upgrade(old));
  await saveProject(p);
  await run(["autosave"], "readwrite", (s) => s.delete("current"));
  return p;
}

// auto ones are made while working, and only the newest few are kept.
async function takeSnapshot(project, name, auto = false) {
  const snap = { id: m.newId(), projectId: project.id, name, auto, at: Date.now(), thumb: thumbnail(project, 200), project };
  const extra = auto ? (await snapshots(project.id)).filter((s) => s.auto).slice(AUTO_KEPT - 1) : [];
  await run(["snapshots"], "readwrite", (s) => { s.put(snap, snap.id); for (const old of extra) s.delete(old.id); });
}
const snapshots = async (projectId) => (await run(["snapshots"], "readonly", (s) => s.getAll())).filter((s) => s.projectId === projectId).sort((a, b) => b.at - a.at);
const deleteSnapshot = (id) => run(["snapshots"], "readwrite", (s) => { s.delete(id); });

const poses = async () => (await run(["poses"], "readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at);
const savePose = (pose) => run(["poses"], "readwrite", (s) => { s.put(pose, pose.id); });
const deletePose = (id) => run(["poses"], "readwrite", (s) => { s.delete(id); });

const clips = async () => (await run(["clips"], "readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at);
const saveClip = (clip) => run(["clips"], "readwrite", (s) => { s.put(clip, clip.id); });
const deleteClip = (id) => run(["clips"], "readwrite", (s) => { s.delete(id); });
// The pictures on the reference board, as one list.
const board = () => run(["board"], "readonly", (s) => s.get("pictures"));
const saveBoard = (list) => run(["board"], "readwrite", (s) => { s.put(list, "pictures"); });

m.library = { clips, saveClip, deleteClip, board, saveBoard, thumbnail, saveProject, loadProject, cards, deleteProject, copyProject, adoptOld, takeSnapshot, snapshots, deleteSnapshot, poses, savePose, deletePose };
})();
