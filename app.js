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
const boardList = document.querySelector("#board-list");
const addBoardButton = document.querySelector("#add-board");
const boardNameInput = document.querySelector("#board-name");
const boardColors = document.querySelector("#board-colors");
const boardResizeHandle = document.querySelector("#board-resize");
const noteColors = document.querySelector("#note-colors");

const STORAGE_KEY = "pinboard-state";
const NOTE_COLORS = ["yellow", "green", "peach", "blue", "lavender"];
let boards = [];
let activeBoardId = null;
let notes = [];
let connections = [];
let selectedId = null;
let selectedConnection = null;
let connectFromId = null;
let toastTimer = null;
let selectedNoteColor = "yellow";

function noteColorName(color) {
  if (typeof color === "number") return NOTE_COLORS[color] || "yellow";
  return NOTE_COLORS.includes(color) ? color : "yellow";
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.boards) && saved.boards.length) {
      boards = saved.boards.map((boardItem) => ({
        ...boardItem,
        notes: Array.isArray(boardItem.notes) ? boardItem.notes.map((note) => ({
          ...note,
          width: note.width || 210,
          height: note.height || 155,
          color: noteColorName(note.color),
        })) : [],
        connections: Array.isArray(boardItem.connections) ? boardItem.connections : [],
        color: boardItem.color || "cork",
        height: boardItem.height || 560,
      }));
      activeBoardId = saved.activeBoardId && boards.some((item) => item.id === saved.activeBoardId)
        ? saved.activeBoardId
        : boards[0].id;
      syncActiveBoard();
      return;
    }
    if (saved && Array.isArray(saved.notes)) {
      const migratedNotes = saved.notes.map((note) => ({
        ...note,
        width: note.width || 210,
        height: note.height || 155,
        color: noteColorName(note.color),
      }));
      boards = [{
        id: makeId(),
        name: "My board",
        color: "cork",
        height: 560,
        notes: migratedNotes,
        connections: Array.isArray(saved.connections) ? saved.connections : [],
      }];
      activeBoardId = boards[0].id;
      syncActiveBoard();
      return;
    }
  } catch (_) {}

  const firstNotes = [
    { id: makeId(), text: "Ship the first version", x: 12, y: 18, rotation: -3, color: 0 },
    { id: makeId(), text: "Ask for honest feedback", x: 52, y: 14, rotation: 2, color: 1 },
    { id: makeId(), text: "Keep it simple,\nmake it useful.", x: 31, y: 55, rotation: -1, color: 2 },
  ];
  boards = [{
    id: makeId(),
    name: "My board",
    color: "cork",
    height: 560,
    notes: firstNotes,
    connections: [],
  }];
  activeBoardId = boards[0].id;
  syncActiveBoard();
}

function saveState() {
  syncActiveBoardData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ boards, activeBoardId }));
}

function syncActiveBoard() {
  const active = boards.find((item) => item.id === activeBoardId) || boards[0];
  activeBoardId = active.id;
  notes = active.notes;
  connections = active.connections;
  selectedId = null;
  selectedConnection = null;
}

function syncActiveBoardData() {
  const active = boards.find((item) => item.id === activeBoardId);
  if (!active) return;
  active.notes = notes;
  active.connections = connections;
}

function currentBoard() {
  return boards.find((item) => item.id === activeBoardId);
}

function renderBoardList() {
  boardList.innerHTML = "";
  boards.forEach((boardItem) => {
    const item = document.createElement("div");
    item.className = `board-list-item${boardItem.id === activeBoardId ? " active" : ""}`;

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "board-select";
    selectButton.innerHTML = `<span class="board-list-dot ${boardItem.color || "cork"}"></span><span></span>`;
    selectButton.querySelector("span:last-child").textContent = boardItem.name;
    selectButton.addEventListener("click", () => switchBoard(boardItem.id));

    const deleteButtonElement = document.createElement("button");
    deleteButtonElement.type = "button";
    deleteButtonElement.className = "board-delete";
    deleteButtonElement.title = `Delete ${boardItem.name}`;
    deleteButtonElement.setAttribute("aria-label", `Delete ${boardItem.name}`);
    deleteButtonElement.textContent = "×";
    deleteButtonElement.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteBoard(boardItem.id);
    });

    item.append(selectButton, deleteButtonElement);
    boardList.appendChild(item);
  });
}

function deleteBoard(id) {
  const boardItem = boards.find((item) => item.id === id);
  if (!boardItem) return;
  if (!window.confirm(`Delete "${boardItem.name}"?`)) return;

  syncActiveBoardData();
  const removedActiveBoard = id === activeBoardId;
  boards = boards.filter((item) => item.id !== id);

  if (!boards.length) {
    boards = [{
      id: makeId(),
      name: "My board",
      color: "cork",
      height: 560,
      notes: [],
      connections: [],
    }];
  }

  if (removedActiveBoard || !boards.some((item) => item.id === activeBoardId)) {
    activeBoardId = boards[0].id;
  }
  syncActiveBoard();
  saveState();
  renderBoardList();
  applyActiveBoard();
  showToast("Board deleted");
}

function applyActiveBoard() {
  const active = currentBoard();
  if (!active) return;
  notes.forEach((note) => {
    if (typeof note.yPx !== "number") {
      note.yPx = ((typeof note.y === "number" ? note.y : 12) / 100) * (active.height || 560);
    }
  });
  boardNameInput.value = active.name;
  board.style.height = `${active.height || 560}px`;
  board.style.flexBasis = `${active.height || 560}px`;
  board.classList.remove("cork", "sage", "blue", "rose");
  board.classList.add(active.color || "cork");
  board.querySelectorAll(".note").forEach((element) => element.remove());
  notes.forEach(renderNote);
  selectedId = null;
  selectedConnection = null;
  connectFromId = null;
  connectButton.classList.remove("active");
  boardColors.querySelectorAll(".color-swatch").forEach((swatch) => {
    swatch.classList.toggle("active", swatch.dataset.color === (active.color || "cork"));
  });
  updateCount();
  requestAnimationFrame(renderConnections);
}

function switchBoard(id) {
  syncActiveBoardData();
  activeBoardId = id;
  syncActiveBoard();
  saveState();
  renderBoardList();
  applyActiveBoard();
  showToast(`Opened ${currentBoard().name}`);
}

function addBoard() {
  syncActiveBoardData();
  const boardItem = {
    id: makeId(),
    name: `Board ${boards.length + 1}`,
    color: "cork",
    height: 560,
    notes: [],
    connections: [],
  };
  boards.push(boardItem);
  activeBoardId = boardItem.id;
  syncActiveBoard();
  saveState();
  renderBoardList();
  applyActiveBoard();
  boardNameInput.focus();
  boardNameInput.select();
  showToast("New board created");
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
  deleteButton.disabled = !selectedId && !selectedConnection;
  deleteButton.title = selectedConnection
    ? "Remove selected connection"
    : "Remove selected note";
}

function randomPosition() {
  const boardRect = board.getBoundingClientRect();
  const boardStyle = getComputedStyle(board);
  const contentLeft = boardRect.left + parseFloat(boardStyle.borderLeftWidth || "0");
  const contentTop = boardRect.top + parseFloat(boardStyle.borderTopWidth || "0");
  const contentWidth = board.clientWidth;
  const contentHeight = board.clientHeight;
  const noteWidth = 210;
  const noteHeight = 155;

  const visibleLeft = Math.max(contentLeft, 0);
  const visibleRight = Math.min(contentLeft + contentWidth, window.innerWidth);
  const visibleTop = Math.max(contentTop, 0);
  const visibleBottom = Math.min(contentTop + contentHeight, window.innerHeight);

  const boardMinLeft = 12;
  const boardMaxLeft = Math.max(boardMinLeft, contentWidth - noteWidth - 12);
  const requestedMinLeft = Math.max(boardMinLeft, visibleLeft - contentLeft);
  const requestedMaxLeft = Math.min(boardMaxLeft, visibleRight - contentLeft - noteWidth - 12);
  const minLeft = Math.min(requestedMinLeft, boardMaxLeft);
  const maxLeft = Math.max(minLeft, requestedMaxLeft);

  const boardMinTop = 12;
  const boardMaxTop = Math.max(boardMinTop, contentHeight - noteHeight - 12);
  const requestedMinTop = Math.max(boardMinTop, visibleTop - contentTop);
  const requestedMaxTop = Math.min(boardMaxTop, visibleBottom - contentTop - noteHeight - 12);
  const minTop = Math.min(requestedMinTop, boardMaxTop);
  const maxTop = Math.max(minTop, requestedMaxTop);

  const used = notes.map((note) => ({
    left: ((note.x || 8) / 100) * contentWidth,
    top: typeof note.yPx === "number"
      ? note.yPx
      : ((typeof note.y === "number" ? note.y : 12) / 100) * contentHeight,
  }));

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const left = minLeft + Math.random() * Math.max(0, maxLeft - minLeft);
    const top = minTop + Math.random() * Math.max(0, maxTop - minTop);
    const tooClose = used.some((usedPosition) =>
      Math.abs(usedPosition.left - left) < 24 &&
      Math.abs(usedPosition.top - top) < 24
    );
    if (!tooClose) {
      return {
        x: (left / contentWidth) * 100,
        yPx: top,
      };
    }
  }
  return {
    x: (minLeft / contentWidth) * 100,
    yPx: minTop,
  };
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
    y: position.yPx / (board.clientHeight || 560) * 100,
    yPx: position.yPx,
    width: 210,
    height: 155,
    rotation: Math.floor(Math.random() * 9) - 4,
    color: selectedNoteColor,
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
  element.className = `note ${noteColorName(note.color)}`;
  element.dataset.id = note.id;
  element.style.left = `${note.x}%`;
  if (typeof note.yPx === "number") {
    element.style.top = `${note.yPx}px`;
  } else {
    element.style.top = `${note.y}%`;
  }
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
  fitNoteText(element);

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

function fitNoteText(element) {
  const textElement = element.querySelector(".note-text");
  if (!textElement) return;
  textElement.style.overflow = "hidden";

  let low = 13;
  let high = 26;
  let fitted = 13;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const size = (low + high) / 2;
    textElement.style.fontSize = `${size}px`;
    const fits = textElement.scrollHeight <= textElement.clientHeight &&
      textElement.scrollWidth <= textElement.clientWidth;
    if (fits) {
      fitted = size;
      low = size;
    } else {
      high = size;
    }
  }

  textElement.style.fontSize = `${Math.floor(fitted)}px`;
  if (textElement.scrollHeight > textElement.clientHeight) {
    textElement.style.overflowY = "auto";
  }
}

function fitEditorText(editor, element) {
  let low = 13;
  let high = 26;
  let fitted = 13;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const size = (low + high) / 2;
    editor.style.fontSize = `${size}px`;
    if (editor.scrollHeight <= editor.clientHeight &&
      editor.scrollWidth <= editor.clientWidth) {
      fitted = size;
      low = size;
    } else {
      high = size;
    }
  }
  editor.style.fontSize = `${Math.floor(fitted)}px`;
}

function beginEdit(note, element) {
  const textElement = element.querySelector(".note-text");
  if (element.querySelector(".note-editor")) return;

  const editor = document.createElement("textarea");
  editor.className = "note-editor";
  editor.value = note.text;
  textElement.replaceWith(editor);
  fitEditorText(editor, element);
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
    fitNoteText(element);
    saveState();
  }

  editor.addEventListener("blur", () => finish(true));
  editor.addEventListener("input", () => fitEditorText(editor, element));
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
    note.yPx = top;
    note.y = (top / boardRect.height) * 100;
    element.style.left = `${note.x}%`;
    element.style.top = `${top}px`;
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
    fitNoteText(element);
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
  selectedConnection = null;
  document.querySelectorAll(".note").forEach((element) => {
    element.classList.toggle("selected", element.dataset.id === id);
  });
  document.querySelectorAll(".connection-line").forEach((element) => {
    element.classList.remove("selected");
  });
  const note = notes.find((item) => item.id === id);
  if (note) setSelectedNoteColor(noteColorName(note.color), false);
  updateCount();
}

function setSelectedNoteColor(color, updateSelectedNote = true) {
  selectedNoteColor = noteColorName(color);
  noteColors.querySelectorAll(".note-swatch").forEach((swatch) => {
    swatch.classList.toggle("active", swatch.dataset.color === selectedNoteColor);
  });
  if (updateSelectedNote && selectedId) {
    const note = notes.find((item) => item.id === selectedId);
    if (!note) return;
    note.color = selectedNoteColor;
    const element = document.querySelector(`.note[data-id="${selectedId}"]`);
    if (element) {
      NOTE_COLORS.forEach((name) => element.classList.remove(name));
      element.classList.add(selectedNoteColor);
    }
    saveState();
  }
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
  if (selectedConnection) {
    connections = connections.filter((pair) =>
      !((pair.from === selectedConnection.from && pair.to === selectedConnection.to) ||
        (pair.to === selectedConnection.from && pair.from === selectedConnection.to))
    );
    selectedConnection = null;
    renderConnections();
    updateCount();
    saveState();
    showToast("Connection removed");
    return;
  }

  if (!selectedId) return;
  notes = notes.filter((note) => note.id !== selectedId);
  connections = connections.filter((pair) => pair.from !== selectedId && pair.to !== selectedId);
  const element = document.querySelector(`.note[data-id="${selectedId}"]`);
  if (element) element.remove();
  selectedId = null;
  selectedConnection = null;
  connectFromId = null;
  connectButton.classList.remove("active");
  renderConnections();
  updateCount();
  saveState();
  showToast("Note removed");
}

function clearBoard() {
  if (!notes.length) return;
  if (!window.confirm("Clear all notes from this board?")) return;
  notes = [];
  connections = [];
  selectedId = null;
  selectedConnection = null;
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
    const d = `M ${x1} ${y1} C ${x1} ${y1 - curve}, ${x2} ${y2 - curve}, ${x2} ${y2}`;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", d);
    line.setAttribute("class", "connection-line");
    if (selectedConnection &&
      ((selectedConnection.from === pair.from && selectedConnection.to === pair.to) ||
        (selectedConnection.to === pair.from && selectedConnection.from === pair.to))) {
      line.classList.add("selected");
    }

    const hitArea = document.createElementNS("http://www.w3.org/2000/svg", "path");
    hitArea.setAttribute("d", d);
    hitArea.setAttribute("class", "connection-hit");
    hitArea.setAttribute("role", "button");
    hitArea.setAttribute("tabindex", "0");
    hitArea.setAttribute("aria-label", "Select connection");
    hitArea.addEventListener("click", (event) => {
      event.stopPropagation();
      selectedId = null;
      selectedConnection = { from: pair.from, to: pair.to };
      document.querySelectorAll(".note").forEach((element) => element.classList.remove("selected"));
      renderConnections();
      updateCount();
      showToast("Connection selected");
    });
    hitArea.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectedId = null;
        selectedConnection = { from: pair.from, to: pair.to };
        document.querySelectorAll(".note").forEach((element) => element.classList.remove("selected"));
        renderConnections();
        updateCount();
      }
    });

    connectionsSvg.appendChild(line);
    connectionsSvg.appendChild(hitArea);
  });
}

addButton.addEventListener("click", addNote);
noteInput.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") addNote();
});
deleteButton.addEventListener("click", removeSelected);
clearButton.addEventListener("click", clearBoard);
addBoardButton.addEventListener("click", addBoard);
boardNameInput.addEventListener("input", () => {
  const active = currentBoard();
  if (!active) return;
  active.name = boardNameInput.value.trim() || "Untitled board";
  renderBoardList();
  saveState();
});
boardNameInput.addEventListener("blur", () => {
  const active = currentBoard();
  if (!active) return;
  active.name = boardNameInput.value.trim() || "Untitled board";
  boardNameInput.value = active.name;
  renderBoardList();
  saveState();
});
boardColors.addEventListener("click", (event) => {
  const swatch = event.target.closest(".color-swatch");
  if (!swatch) return;
  const active = currentBoard();
  if (!active) return;
  active.color = swatch.dataset.color;
  board.classList.remove("cork", "sage", "blue", "rose");
  board.classList.add(active.color);
  boardColors.querySelectorAll(".color-swatch").forEach((item) => {
    item.classList.toggle("active", item === swatch);
  });
  renderBoardList();
  saveState();
});
noteColors.addEventListener("click", (event) => {
  const swatch = event.target.closest(".note-swatch");
  if (!swatch) return;
  setSelectedNoteColor(swatch.dataset.color);
});
boardResizeHandle.addEventListener("click", () => {
  const active = currentBoard();
  if (!active) return;
  const currentHeight = active.height || 560;
  const nextHeight = currentHeight + 320;
  active.height = nextHeight;
  board.style.height = `${nextHeight}px`;
  board.style.flexBasis = `${nextHeight}px`;
  document.querySelectorAll(".note").forEach(fitNoteText);
  renderConnections();
  saveState();
  showToast("Board expanded");
});
connectButton.addEventListener("click", () => {
  connectButton.classList.toggle("active");
  connectFromId = null;
  showToast(connectButton.classList.contains("active") ? "Click a pin to begin" : "Connection mode off");
});

board.addEventListener("click", (event) => {
  if (event.target === board || event.target === connectionsSvg) {
    selectedId = null;
    selectedConnection = null;
    document.querySelectorAll(".note").forEach((element) => element.classList.remove("selected"));
    document.querySelectorAll(".connection-line").forEach((element) => element.classList.remove("selected"));
    updateCount();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key !== "Delete" && event.key !== "Backspace") return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (!selectedId && !selectedConnection) return;
  event.preventDefault();
  removeSelected();
});

window.addEventListener("resize", () => {
  document.querySelectorAll(".note").forEach(fitNoteText);
  renderConnections();
});

loadState();
renderBoardList();
applyActiveBoard();

if (document.fonts?.ready) {
  document.fonts.ready.then(() => {
    document.querySelectorAll(".note").forEach(fitNoteText);
  });
}
