const board = document.querySelector("#board");
const connectionsSvg = document.querySelector("#connections");
const noteInput = document.querySelector("#note-input");
const addButton = document.querySelector("#add-note");
const clearButton = document.querySelector("#clear-board");
const connectButton = document.querySelector("#connect-button");
const deleteButton = document.querySelector("#delete-button");
const noteCount = document.querySelector("#note-count");
const emptyState = document.querySelector("#empty-state");
const toast = document.querySelector("#toast");

const STORAGE_KEY = "pinboard-state";
let notes = [];
let connections = [];
let selectedId = null;
let connectFromId = null;
let toastTimer = null;

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.notes)) {
      notes = saved.notes.map((note) => ({
        ...note,
        width: note.width || 210,
        height: note.height || 155,
      }));
      connections = Array.isArray(saved.connections) ? saved.connections : [];
      return;
    }
  } catch (_) {}

  notes = [
    { id: makeId(), text: "Ship the first version", x: 12, y: 18, rotation: -3, color: 0 },
    { id: makeId(), text: "Ask for honest feedback", x: 52, y: 14, rotation: 2, color: 1 },
    { id: makeId(), text: "Keep it simple,\nmake it useful.", x: 31, y: 55, rotation: -1, color: 2 },
  ];
  connections = [];
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ notes, connections }));
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

function updateCount() {
  const count = notes.length;
  noteCount.textContent = `${count} ${count === 1 ? "note" : "notes"}`;
  emptyState.hidden = count > 0;
  deleteButton.disabled = !selectedId;
}

function randomPosition() {
  const used = notes.map((note) => [note.x, note.y]);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const x = 8 + Math.random() * 68;
    const y = 12 + Math.random() * 62;
    const tooClose = used.some(([ux, uy]) => Math.abs(ux - x) < 24 && Math.abs(uy - y) < 24);
    if (!tooClose) return { x, y };
  }
  return { x: 8 + Math.random() * 68, y: 12 + Math.random() * 62 };
}

function addNote() {
  const text = noteInput.value.trim();
  if (!text) {
    noteInput.focus();
    showToast("Write a thought first");
    return;
  }

  const position = randomPosition();
  const note = {
    id: makeId(),
    text,
    x: position.x,
    y: position.y,
    width: 210,
    height: 155,
    rotation: Math.floor(Math.random() * 9) - 4,
    color: notes.length % 5,
  };
  notes.push(note);
  noteInput.value = "";
  renderNote(note);
  updateCount();
  saveState();
  showToast("Pinned to board");
}

function renderNote(note) {
  const element = document.createElement("article");
  element.className = "note";
  element.dataset.id = note.id;
  element.style.left = `${note.x}%`;
  element.style.top = `${note.y}%`;
  element.style.width = `${note.width || 210}px`;
  element.style.height = `${note.height || 155}px`;
  element.style.setProperty("--rotation", `${note.rotation}deg`);
  element.innerHTML = `
    <button class="pin" type="button" aria-label="Start a connection"></button>
    <p class="note-text"></p>
    <button class="resize-handle" type="button" aria-label="Resize note"></button>
  `;
  element.querySelector(".note-text").textContent = note.text;
  board.appendChild(element);

  element.addEventListener("pointerdown", startDrag);
  element.querySelector(".resize-handle").addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    startResize(event, note, element);
  });
  element.addEventListener("dblclick", (event) => {
    if (event.target.classList.contains("resize-handle")) return;
    event.stopPropagation();
    beginEdit(note, element);
  });
  element.addEventListener("click", (event) => {
    if (event.target.classList.contains("pin")) {
      handlePinClick(note.id);
      return;
    }
    if (event.target.classList.contains("resize-handle")) return;
    if (connectButton.classList.contains("active")) {
      handleConnectionSelection(note.id);
      return;
    }
    selectNote(note.id);
  });
}

function beginEdit(note, element) {
  const textElement = element.querySelector(".note-text");
  if (element.querySelector(".note-editor")) return;

  const editor = document.createElement("textarea");
  editor.className = "note-editor";
  editor.value = note.text;
  textElement.replaceWith(editor);
  editor.focus();
  editor.setSelectionRange(editor.value.length, editor.value.length);

  let finished = false;
  function finish(save) {
    if (finished) return;
    finished = true;
    if (save) {
      const nextText = editor.value.trim();
      if (nextText) note.text = nextText;
    }
    const replacement = document.createElement("p");
    replacement.className = "note-text";
    replacement.textContent = note.text;
    editor.replaceWith(replacement);
    saveState();
  }

  editor.addEventListener("blur", () => finish(true));
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
      editor.blur();
    }
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      finish(true);
      editor.blur();
    }
  });
}

function startDrag(event) {
  if (
    event.target.classList.contains("pin") ||
    event.target.classList.contains("resize-handle") ||
    event.target.classList.contains("note-editor")
  ) return;
  const element = event.currentTarget;
  const note = notes.find((item) => item.id === element.dataset.id);
  if (!note) return;

  selectNote(note.id);
  element.setPointerCapture(event.pointerId);
  element.classList.add("dragging");

  const boardRect = board.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  const offsetX = event.clientX - elementRect.left;
  const offsetY = event.clientY - elementRect.top;

  function move(pointerEvent) {
    const maxX = boardRect.width - elementRect.width - 12;
    const maxY = boardRect.height - elementRect.height - 12;
    const left = Math.max(12, Math.min(maxX, pointerEvent.clientX - boardRect.left - offsetX));
    const top = Math.max(12, Math.min(maxY, pointerEvent.clientY - boardRect.top - offsetY));
    note.x = (left / boardRect.width) * 100;
    note.y = (top / boardRect.height) * 100;
    element.style.left = `${note.x}%`;
    element.style.top = `${note.y}%`;
    renderConnections();
  }

  function end() {
    element.classList.remove("dragging");
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", end);
    element.removeEventListener("pointercancel", end);
    saveState();
  }

  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", end);
  element.addEventListener("pointercancel", end);
}

function startResize(event, note, element) {
  event.preventDefault();
  element.setPointerCapture(event.pointerId);
  element.classList.add("resizing");
  const boardRect = board.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  const startX = event.clientX;
  const startY = event.clientY;
  const startWidth = elementRect.width;
  const startHeight = elementRect.height;

  function resize(pointerEvent) {
    const maxWidth = boardRect.width - (elementRect.left - boardRect.left) - 12;
    const maxHeight = boardRect.height - (elementRect.top - boardRect.top) - 12;
    const width = Math.max(150, Math.min(maxWidth, startWidth + pointerEvent.clientX - startX));
    const height = Math.max(110, Math.min(maxHeight, startHeight + pointerEvent.clientY - startY));
    note.width = Math.round(width);
    note.height = Math.round(height);
    element.style.width = `${note.width}px`;
    element.style.height = `${note.height}px`;
    renderConnections();
  }

  function end() {
    element.classList.remove("resizing");
    element.removeEventListener("pointermove", resize);
    element.removeEventListener("pointerup", end);
    element.removeEventListener("pointercancel", end);
    saveState();
  }

  element.addEventListener("pointermove", resize);
  element.addEventListener("pointerup", end);
  element.addEventListener("pointercancel", end);
}

function selectNote(id) {
  selectedId = id;
  document.querySelectorAll(".note").forEach((element) => {
    element.classList.toggle("selected", element.dataset.id === id);
  });
  updateCount();
}

function handlePinClick(id) {
  connectButton.classList.add("active");
  handleConnectionSelection(id);
}

function handleConnectionSelection(id) {
  selectNote(id);
  if (!connectFromId) {
    connectFromId = id;
    showToast("Choose another pin");
    return;
  }

  if (connectFromId === id) {
    connectFromId = null;
    connectButton.classList.remove("active");
    showToast("Connection cancelled");
    return;
  }

  const exists = connections.some((pair) =>
    (pair.from === connectFromId && pair.to === id) ||
    (pair.to === connectFromId && pair.from === id)
  );
  if (!exists) connections.push({ from: connectFromId, to: id });
  connectFromId = null;
  connectButton.classList.remove("active");
  renderConnections();
  saveState();
  showToast(exists ? "Already connected" : "Notes connected");
}

function removeSelected() {
  if (!selectedId) return;
  notes = notes.filter((note) => note.id !== selectedId);
  connections = connections.filter((pair) => pair.from !== selectedId && pair.to !== selectedId);
  const element = document.querySelector(`.note[data-id="${selectedId}"]`);
  if (element) element.remove();
  selectedId = null;
  connectFromId = null;
  connectButton.classList.remove("active");
  renderConnections();
  updateCount();
  saveState();
  showToast("Note removed");
}

function clearBoard() {
  if (!notes.length) return;
  notes = [];
  connections = [];
  selectedId = null;
  connectFromId = null;
  document.querySelectorAll(".note").forEach((element) => element.remove());
  connectButton.classList.remove("active");
  renderConnections();
  updateCount();
  saveState();
  showToast("Board cleared");
}

function renderConnections() {
  connectionsSvg.innerHTML = "";
  const boardRect = board.getBoundingClientRect();

  connections.forEach((pair) => {
    const fromElement = document.querySelector(`.note[data-id="${pair.from}"]`);
    const toElement = document.querySelector(`.note[data-id="${pair.to}"]`);
    if (!fromElement || !toElement) return;

    const fromRect = fromElement.getBoundingClientRect();
    const toRect = toElement.getBoundingClientRect();
    const x1 = fromRect.left - boardRect.left + fromRect.width / 2;
    const y1 = fromRect.top - boardRect.top;
    const x2 = toRect.left - boardRect.left + toRect.width / 2;
    const y2 = toRect.top - boardRect.top;
    const curve = Math.abs(y2 - y1) * 0.15 + 20;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M ${x1} ${y1} C ${x1} ${y1 - curve}, ${x2} ${y2 - curve}, ${x2} ${y2}`);
    connectionsSvg.appendChild(path);
  });
}

addButton.addEventListener("click", addNote);
noteInput.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") addNote();
});
deleteButton.addEventListener("click", removeSelected);
clearButton.addEventListener("click", clearBoard);
connectButton.addEventListener("click", () => {
  connectButton.classList.toggle("active");
  connectFromId = null;
  showToast(connectButton.classList.contains("active") ? "Click a pin to begin" : "Connection mode off");
});

board.addEventListener("click", (event) => {
  if (event.target === board || event.target === connectionsSvg) {
    selectedId = null;
    document.querySelectorAll(".note").forEach((element) => element.classList.remove("selected"));
    updateCount();
  }
});

window.addEventListener("resize", renderConnections);

loadState();
notes.forEach(renderNote);
updateCount();
requestAnimationFrame(renderConnections);
