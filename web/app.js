const state = {
  config: {
    mode: "webhook",
    webhookUrl: "",
    botToken: "",
    channelId: "",
    username: "",
    avatarUrl: "",
    delaySeconds: 1,
  },
  posts: [],
};

const imagePreviewCache = new Map();

const els = {
  posts: document.querySelector("#posts"),
  postTemplate: document.querySelector("#postTemplate"),
  postCount: document.querySelector("#postCount"),
  previewList: document.querySelector("#previewList"),
  statusList: document.querySelector("#statusList"),
  publish: document.querySelector("#publish"),
  webhookMode: document.querySelector("#webhookMode"),
  botMode: document.querySelector("#botMode"),
  webhookUrl: document.querySelector("#webhookUrl"),
  botToken: document.querySelector("#botToken"),
  channelId: document.querySelector("#channelId"),
  username: document.querySelector("#username"),
  avatarUrl: document.querySelector("#avatarUrl"),
  delaySeconds: document.querySelector("#delaySeconds"),
  workspace: document.querySelector(".workspace"),
  panelSplitter: document.querySelector("#panelSplitter"),
  contextMenu: document.querySelector("#contextMenu"),
  contextPaste: document.querySelector("#contextPaste"),
};

let contextTarget = null;
let splitterDrag = null;

const menuCommands = {
  addPost: () => document.querySelector("#addPost").click(),
  addImages: () => addImagesToSequence(),
  saveProject: () => document.querySelector("#saveProject").click(),
  loadProject: () => document.querySelector("#loadProject").click(),
  publish: () => document.querySelector("#publish").click(),
  scrollPostsTop: () => document.querySelector(".editor-pane").scrollTo({ top: 0, behavior: "smooth" }),
  scrollPreviewTop: () => document.querySelector(".preview-list").scrollTo({ top: 0, behavior: "smooth" }),
  formattingHelp: () => openFormattingModal(),
  about: () => openHelpModal(),
};

const buttonTooltips = {
  addPost: "Add a blank post.",
  saveProject: "Save this sequence to a project file.",
  loadProject: "Load a saved project file.",
  publish: "Publish included posts to Discord.",
  webhookMode: "Publish through a Discord webhook URL.",
  botMode: "Publish through a bot token and channel ID.",
};

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
}

function emptyPost(imagePath = "") {
  return {
    id: uid(),
    enabled: true,
    content: "",
    imagePath,
  };
}

function syncConfigFromInputs() {
  state.config.webhookUrl = els.webhookUrl.value;
  state.config.botToken = els.botToken.value;
  state.config.channelId = els.channelId.value;
  state.config.username = els.username.value;
  state.config.avatarUrl = els.avatarUrl.value;
  state.config.delaySeconds = Number(els.delaySeconds.value || 0);
}

function syncInputsFromConfig() {
  els.webhookUrl.value = state.config.webhookUrl || "";
  els.botToken.value = state.config.botToken || "";
  els.channelId.value = state.config.channelId || "";
  els.username.value = state.config.username || "";
  els.avatarUrl.value = state.config.avatarUrl || "";
  els.delaySeconds.value = state.config.delaySeconds ?? 1;
  setMode(state.config.mode || "webhook");
}

function setMode(mode) {
  state.config.mode = mode;
  els.webhookMode.classList.toggle("active", mode === "webhook");
  els.botMode.classList.toggle("active", mode === "bot");
  document.querySelectorAll(".webhook-only").forEach((node) => {
    node.classList.toggle("hidden", mode !== "webhook");
  });
  document.querySelectorAll(".bot-only").forEach((node) => {
    node.classList.toggle("hidden", mode !== "bot");
  });
  renderPreview();
}

function renderPosts() {
  els.posts.textContent = "";
  state.posts.forEach((post, index) => {
    const node = els.postTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = post.id;
    node.querySelector(".row-index").textContent = String(index + 1).padStart(2, "0");
    node.querySelector(".enabled").checked = post.enabled !== false;
    node.querySelector(".content").value = post.content || "";
    node.querySelector(".image-path").value = post.imagePath || "";
    node.querySelector(".move-up").disabled = index === 0;
    node.querySelector(".move-down").disabled = index === state.posts.length - 1;
    els.posts.appendChild(node);
  });
  els.postCount.textContent = state.posts.length;
  renderPreview();
}

function fileUrl(path) {
  if (!path) {
    return "";
  }
  if (/^https?:\/\//i.test(path) || /^file:\/\//i.test(path)) {
    return path;
  }
  const normalized = path.replaceAll("\\", "/");
  if (normalized.startsWith("//")) {
    return encodeURI(`file:${normalized}`);
  }
  return encodeURI(`file:///${normalized}`);
}

function fileName(path) {
  return (path || "").split(/[\\/]/).filter(Boolean).pop() || "Attached image";
}

function canUsePywebview() {
  return Boolean(window.pywebview && window.pywebview.api);
}

function showAttachmentFallback(attachment, path) {
  const fallback = document.createElement("div");
  fallback.className = "preview-file";
  fallback.textContent = fileName(path);
  attachment.replaceChildren(fallback);
}

async function hydratePreviewImage(image, path, attachment) {
  if (!path || !canUsePywebview()) {
    return;
  }
  if (imagePreviewCache.has(path)) {
    const cached = imagePreviewCache.get(path);
    if (cached) {
      image.src = cached;
    } else {
      showAttachmentFallback(attachment, path);
    }
    return;
  }

  try {
    const result = await window.pywebview.api.image_preview(path);
    if (result.ok && result.dataUrl) {
      imagePreviewCache.set(path, result.dataUrl);
      image.src = result.dataUrl;
    } else {
      imagePreviewCache.set(path, "");
      showAttachmentFallback(attachment, path);
    }
  } catch (error) {
    imagePreviewCache.set(path, "");
    showAttachmentFallback(attachment, path);
  }
}

function previewName() {
  if (state.config.mode === "webhook" && state.config.username.trim()) {
    return state.config.username.trim();
  }
  return "Publisher";
}

function previewInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "C";
}

function appendDiscordText(parent, text) {
  const tokenPattern = /(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|`[^`\n]+`|\|\|[\s\S]+?\|\||\*\*[\s\S]+?\*\*|__[\s\S]+?__|~~[\s\S]+?~~|\*[^*\n]+?\*|_[^_\n]+?_|https?:\/\/[^\s<]+)/g;
  let cursor = 0;
  let match;

  while ((match = tokenPattern.exec(text)) !== null) {
    if (match.index > cursor) {
      parent.appendChild(document.createTextNode(text.slice(cursor, match.index)));
    }

    const token = match[0];
    let node;
    if (token.startsWith("[") && token.includes("](") && token.endsWith(")")) {
      const labelEnd = token.indexOf("](");
      node = document.createElement("a");
      node.href = token.slice(labelEnd + 2, -1);
      node.textContent = token.slice(1, labelEnd);
      node.target = "_blank";
      node.rel = "noreferrer";
    } else if (token.startsWith("**") && token.endsWith("**")) {
      node = document.createElement("strong");
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("__") && token.endsWith("__")) {
      node = document.createElement("span");
      node.className = "discord-underline";
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      node = document.createElement("s");
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("||") && token.endsWith("||")) {
      node = document.createElement("span");
      node.className = "discord-spoiler";
      node.textContent = token.slice(2, -2);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      node = document.createElement("code");
      node.textContent = token.slice(1, -1);
    } else if (token.startsWith("http://") || token.startsWith("https://")) {
      node = document.createElement("a");
      node.href = token;
      node.textContent = token;
      node.target = "_blank";
      node.rel = "noreferrer";
    } else {
      node = document.createElement("em");
      node.textContent = token.slice(1, -1);
    }
    parent.appendChild(node);
    cursor = match.index + token.length;
  }

  if (cursor < text.length) {
    parent.appendChild(document.createTextNode(text.slice(cursor)));
  }
}

function appendDiscordContent(parent, text) {
  const lines = text.split("\n");
  lines.forEach((line, index) => {
    if (index > 0) {
      parent.appendChild(document.createElement("br"));
    }

    const quoteMatch = line.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      const quote = document.createElement("span");
      quote.className = "discord-quote";
      appendDiscordText(quote, quoteMatch[1]);
      parent.appendChild(quote);
      return;
    }

    appendDiscordText(parent, line);
  });
}

function renderPreview() {
  if (!els.previewList) {
    return;
  }
  syncConfigFromInputs();
  els.previewList.textContent = "";

  const visiblePosts = state.posts.filter((post) => {
    return post.enabled !== false && ((post.content || "").trim() || (post.imagePath || "").trim());
  });

  if (!visiblePosts.length) {
    const empty = document.createElement("div");
    empty.className = "preview-empty";
    empty.textContent = "Add a post to preview the channel.";
    els.previewList.appendChild(empty);
    return;
  }

  const name = previewName();
  const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  visiblePosts.forEach((post, index) => {
    const compact = index > 0;
    const message = document.createElement("article");
    message.className = compact ? "preview-message preview-message-compact" : "preview-message";

    const avatar = document.createElement("div");
    avatar.className = "preview-avatar";
    if (compact) {
      avatar.classList.add("preview-avatar-spacer");
    } else if (state.config.avatarUrl.trim()) {
      const avatarImage = document.createElement("img");
      avatarImage.alt = "";
      avatarImage.src = state.config.avatarUrl.trim();
      avatarImage.onerror = () => {
        avatar.textContent = previewInitials(name);
        avatarImage.remove();
      };
      avatar.appendChild(avatarImage);
    } else {
      avatar.textContent = previewInitials(name);
    }

    const body = document.createElement("div");
    if (!compact) {
      const meta = document.createElement("div");
      meta.className = "preview-meta";

      const author = document.createElement("span");
      author.className = "preview-name";
      author.textContent = name;
      meta.appendChild(author);

      const bot = document.createElement("span");
      bot.className = "preview-bot";
      bot.textContent = "APP";
      meta.appendChild(bot);

      const timestamp = document.createElement("span");
      timestamp.className = "preview-time";
      timestamp.textContent = `Today at ${time}`;
      meta.appendChild(timestamp);

      body.appendChild(meta);
    }

    if ((post.content || "").trim()) {
      const content = document.createElement("div");
      content.className = "preview-content";
      appendDiscordContent(content, post.content);
      body.appendChild(content);
    }

    if ((post.imagePath || "").trim()) {
      const attachment = document.createElement("div");
      attachment.className = "preview-attachment";
      const image = document.createElement("img");
      image.alt = fileName(post.imagePath);
      image.src = canUsePywebview()
        ? "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="
        : fileUrl(post.imagePath);
      image.onerror = () => {
        showAttachmentFallback(attachment, post.imagePath);
      };
      attachment.appendChild(image);
      hydratePreviewImage(image, post.imagePath, attachment);
      body.appendChild(attachment);
    }

    message.appendChild(avatar);
    message.appendChild(body);
    els.previewList.appendChild(message);
  });
}

function updatePost(id, patch) {
  const post = state.posts.find((item) => item.id === id);
  if (post) {
    Object.assign(post, patch);
    renderPreview();
  }
}

function formatSelection(textarea, format) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const before = textarea.value.slice(0, start);
  const selected = textarea.value.slice(start, end);
  const after = textarea.value.slice(end);
  const fallback = selected || "text";
  let replacement = fallback;
  let selectStart = start;
  let selectEnd = start + replacement.length;

  if (format === "bold") {
    replacement = `**${fallback}**`;
    selectStart = start + 2;
    selectEnd = selectStart + fallback.length;
  } else if (format === "italic") {
    replacement = `*${fallback}*`;
    selectStart = start + 1;
    selectEnd = selectStart + fallback.length;
  } else if (format === "underline") {
    replacement = `__${fallback}__`;
    selectStart = start + 2;
    selectEnd = selectStart + fallback.length;
  } else if (format === "strike") {
    replacement = `~~${fallback}~~`;
    selectStart = start + 2;
    selectEnd = selectStart + fallback.length;
  } else if (format === "code") {
    replacement = `\`${fallback}\``;
    selectStart = start + 1;
    selectEnd = selectStart + fallback.length;
  } else if (format === "spoiler") {
    replacement = `||${fallback}||`;
    selectStart = start + 2;
    selectEnd = selectStart + fallback.length;
  } else if (format === "quote") {
    replacement = selected
      ? selected.split("\n").map((line) => `> ${line}`).join("\n")
      : "> quoted text";
    selectStart = selected ? start : start + 2;
    selectEnd = selected ? start + replacement.length : replacement.length;
  } else if (format === "link") {
    const label = selected || "link text";
    replacement = `[${label}](https://example.com)`;
    selectStart = start + label.length + 3;
    selectEnd = selectStart + "https://example.com".length;
  }

  textarea.value = `${before}${replacement}${after}`;
  textarea.focus();
  textarea.setSelectionRange(selectStart, selectEnd);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function movePost(id, direction) {
  const index = state.posts.findIndex((item) => item.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= state.posts.length) {
    return;
  }
  const [post] = state.posts.splice(index, 1);
  state.posts.splice(next, 0, post);
  renderPosts();
}

function addStatus(message, kind = "") {
  const item = document.createElement("li");
  item.textContent = message;
  if (kind) {
    item.classList.add(kind);
  }
  els.statusList.prepend(item);
}

function tooltipTextFor(button) {
  if (button.dataset.tooltip) {
    return button.dataset.tooltip;
  }
  if (buttonTooltips[button.id]) {
    return buttonTooltips[button.id];
  }
  if (button.dataset.command) {
    const commandTips = {
      addPost: "Add a blank post.",
      addImages: "Create one new post for each selected image.",
      saveProject: "Save this sequence to a project file.",
      loadProject: "Load a saved project file.",
      publish: "Publish included posts to Discord.",
      scrollPostsTop: "Scroll posts back to the top.",
      scrollPreviewTop: "Scroll the channel preview back to the top.",
      formattingHelp: "Open the Discord text formatting guide.",
      about: "Open app help and usage notes.",
    };
    return commandTips[button.dataset.command] || "";
  }
  return button.getAttribute("title") || button.getAttribute("aria-label") || button.textContent.trim();
}

function showTooltip(button) {
  if (button.classList.contains("menu-trigger") || button.closest("#contextMenu")) {
    return;
  }

  const tooltip = document.querySelector("#tooltip");
  const text = tooltipTextFor(button);
  if (!text) {
    return;
  }

  if (button.hasAttribute("title")) {
    button.dataset.nativeTitle = button.getAttribute("title");
    button.removeAttribute("title");
  }

  tooltip.textContent = text;
  tooltip.classList.remove("hidden");

  const rect = button.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  let left = rect.left + rect.width / 2;
  let top = rect.top - 8;

  left = Math.max(tooltipRect.width / 2 + 8, Math.min(window.innerWidth - tooltipRect.width / 2 - 8, left));
  if (top - tooltipRect.height < 8) {
    top = rect.bottom + tooltipRect.height + 12;
  }

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideTooltip(button) {
  const tooltip = document.querySelector("#tooltip");
  tooltip.classList.add("hidden");
  if (button && button.dataset.nativeTitle) {
    button.setAttribute("title", button.dataset.nativeTitle);
    delete button.dataset.nativeTitle;
  }
}

function isEditableTarget(target) {
  return target && (target.matches("textarea") || target.matches("input[type='text']") || target.matches("input[type='password']"));
}

function insertTextAtCursor(target, text) {
  const start = target.selectionStart ?? target.value.length;
  const end = target.selectionEnd ?? target.value.length;
  target.value = `${target.value.slice(0, start)}${text}${target.value.slice(end)}`;
  const cursor = start + text.length;
  target.focus();
  target.setSelectionRange(cursor, cursor);
  target.dispatchEvent(new Event("input", { bubbles: true }));
  target.dispatchEvent(new Event("change", { bubbles: true }));
}

function showContextMenu(event) {
  const target = event.target;
  if (!isEditableTarget(target)) {
    hideContextMenu();
    return;
  }

  event.preventDefault();
  contextTarget = target;
  els.contextMenu.classList.remove("hidden");

  const rect = els.contextMenu.getBoundingClientRect();
  const left = Math.min(event.clientX, window.innerWidth - rect.width - 8);
  const top = Math.min(event.clientY, window.innerHeight - rect.height - 8);
  els.contextMenu.style.left = `${Math.max(8, left)}px`;
  els.contextMenu.style.top = `${Math.max(8, top)}px`;
}

function hideContextMenu() {
  els.contextMenu.classList.add("hidden");
  contextTarget = null;
}

async function pasteIntoContextTarget() {
  if (!contextTarget) {
    return;
  }

  try {
    const result = await window.pywebview.api.clipboard_text();
    if (result.ok && result.text) {
      insertTextAtCursor(contextTarget, result.text);
    }
  } finally {
    hideContextMenu();
  }
}

function setPanelSplit(percent) {
  const clamped = Math.max(28, Math.min(72, percent));
  els.workspace.style.setProperty("--editor-panel-width", `${clamped}%`);
}

function resetPanelSplit() {
  els.workspace.style.removeProperty("--editor-panel-width");
}

function beginPanelResize(event) {
  if (!els.panelSplitter || window.matchMedia("(max-width: 980px)").matches) {
    return;
  }

  const rect = els.workspace.getBoundingClientRect();
  const splitterWidth = els.panelSplitter.getBoundingClientRect().width;
  splitterDrag = {
    left: rect.left,
    width: rect.width - splitterWidth,
  };
  document.body.classList.add("resizing-panels");
  els.panelSplitter.setPointerCapture(event.pointerId);
  event.preventDefault();
}

function resizePanels(event) {
  if (!splitterDrag) {
    return;
  }

  const percent = ((event.clientX - splitterDrag.left) / splitterDrag.width) * 100;
  setPanelSplit(percent);
}

function endPanelResize(event) {
  if (!splitterDrag) {
    return;
  }

  splitterDrag = null;
  document.body.classList.remove("resizing-panels");
  if (event.pointerId !== undefined) {
    els.panelSplitter.releasePointerCapture(event.pointerId);
  }
}

document.addEventListener("mouseover", (event) => {
  const button = event.target.closest("button");
  if (button) {
    showTooltip(button);
  }
});

document.addEventListener("mouseout", (event) => {
  const button = event.target.closest("button");
  if (button) {
    hideTooltip(button);
  }
});

document.addEventListener("focusin", (event) => {
  if (event.target.matches("button")) {
    showTooltip(event.target);
  }
});

document.addEventListener("focusout", (event) => {
  if (event.target.matches("button")) {
    hideTooltip(event.target);
  }
});

function closeMenus() {
  document.querySelectorAll(".menu.open").forEach((menu) => {
    menu.classList.remove("open");
  });
}

function openHelpModal() {
  document.querySelector("#helpModal").classList.remove("hidden");
}

function closeHelpModal() {
  document.querySelector("#helpModal").classList.add("hidden");
}

function openFormattingModal() {
  document.querySelector("#formattingModal").classList.remove("hidden");
}

function closeFormattingModal() {
  document.querySelector("#formattingModal").classList.add("hidden");
}

document.querySelectorAll(".menu-trigger").forEach((trigger) => {
  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    const menu = trigger.closest(".menu");
    const wasOpen = menu.classList.contains("open");
    closeMenus();
    menu.classList.toggle("open", !wasOpen);
  });
});

document.querySelectorAll(".menu-panel button").forEach((button) => {
  button.addEventListener("click", () => {
    closeMenus();
    const command = menuCommands[button.dataset.command];
    if (command) {
      command();
    }
  });
});

document.addEventListener("click", closeMenus);

document.addEventListener("contextmenu", showContextMenu);

document.addEventListener("click", (event) => {
  if (!event.target.closest("#contextMenu")) {
    hideContextMenu();
  }
});

document.addEventListener("scroll", hideContextMenu, true);

els.panelSplitter.addEventListener("pointerdown", beginPanelResize);
els.panelSplitter.addEventListener("pointermove", resizePanels);
els.panelSplitter.addEventListener("pointerup", endPanelResize);
els.panelSplitter.addEventListener("pointercancel", endPanelResize);
els.panelSplitter.addEventListener("dblclick", resetPanelSplit);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeMenus();
    closeHelpModal();
    closeFormattingModal();
    hideContextMenu();
  }
});

els.contextPaste.addEventListener("click", pasteIntoContextTarget);

document.querySelector("#formattingHelp").addEventListener("click", openFormattingModal);

document.querySelector("#closeHelpModal").addEventListener("click", closeHelpModal);
document.querySelector("#closeFormattingModal").addEventListener("click", closeFormattingModal);

document.querySelector("#helpModal").addEventListener("click", (event) => {
  if (event.target.id === "helpModal") {
    closeHelpModal();
  }
});

document.querySelector("#formattingModal").addEventListener("click", (event) => {
  if (event.target.id === "formattingModal") {
    closeFormattingModal();
  }
});

function projectData() {
  syncConfigFromInputs();
  return {
    version: 1,
    config: state.config,
    posts: state.posts,
  };
}

async function chooseImages() {
  const paths = await window.pywebview.api.choose_images();
  return Array.isArray(paths) ? paths : [];
}

async function addImagesToSequence() {
  const paths = await chooseImages();
  paths.forEach((path) => state.posts.push(emptyPost(path)));
  renderPosts();
  if (paths.length) {
    addStatus(`Added ${paths.length} image post(s).`, "ok");
  }
}

document.querySelector("#addPost").addEventListener("click", () => {
  state.posts.push(emptyPost());
  renderPosts();
});

document.querySelector("#saveProject").addEventListener("click", async () => {
  const result = await window.pywebview.api.save_project(projectData());
  addStatus(result.message, result.ok ? "ok" : "error");
});

document.querySelector("#loadProject").addEventListener("click", async () => {
  const result = await window.pywebview.api.load_project();
  if (!result.ok) {
    addStatus(result.message, "error");
    return;
  }
  Object.assign(state.config, result.data.config || {});
  state.posts = Array.isArray(result.data.posts) ? result.data.posts : [];
  state.posts.forEach((post) => {
    post.id = post.id || uid();
  });
  syncInputsFromConfig();
  renderPosts();
  addStatus(result.message, "ok");
});

els.publish.addEventListener("click", async () => {
  els.publish.disabled = true;
  addStatus("Publishing started.");
  try {
    const result = await window.pywebview.api.publish(projectData());
    (result.results || []).forEach((entry) => {
      addStatus(`Post ${entry.index}: ${entry.message}`, entry.ok ? "ok" : "error");
    });
    addStatus(result.message, result.ok ? "ok" : "error");
  } catch (error) {
    addStatus(String(error), "error");
  } finally {
    els.publish.disabled = false;
  }
});

els.posts.addEventListener("input", (event) => {
  const row = event.target.closest(".post-row");
  if (!row) {
    return;
  }
  if (event.target.classList.contains("content")) {
    updatePost(row.dataset.id, { content: event.target.value });
  }
  if (event.target.classList.contains("image-path")) {
    updatePost(row.dataset.id, { imagePath: event.target.value });
  }
});

els.posts.addEventListener("change", (event) => {
  const row = event.target.closest(".post-row");
  if (row && event.target.classList.contains("enabled")) {
    updatePost(row.dataset.id, { enabled: event.target.checked });
  }
});

els.posts.addEventListener("click", async (event) => {
  const row = event.target.closest(".post-row");
  if (!row) {
    return;
  }
  if (event.target.classList.contains("format-btn")) {
    const textarea = row.querySelector(".content");
    formatSelection(textarea, event.target.dataset.format);
  }
  if (event.target.classList.contains("remove")) {
    state.posts = state.posts.filter((post) => post.id !== row.dataset.id);
    renderPosts();
  }
  if (event.target.classList.contains("move-up")) {
    movePost(row.dataset.id, -1);
  }
  if (event.target.classList.contains("move-down")) {
    movePost(row.dataset.id, 1);
  }
  if (event.target.classList.contains("pick-image")) {
    const [path] = await chooseImages();
    if (path) {
      updatePost(row.dataset.id, { imagePath: path });
      renderPosts();
    }
  }
});

els.webhookMode.addEventListener("click", () => setMode("webhook"));
els.botMode.addEventListener("click", () => setMode("bot"));

[els.username, els.avatarUrl, els.delaySeconds, els.webhookUrl, els.botToken, els.channelId].forEach((input) => {
  input.addEventListener("input", renderPreview);
});

els.delaySeconds.addEventListener("change", renderPreview);

state.posts = [
  emptyPost(),
  emptyPost(),
  emptyPost(),
];

syncInputsFromConfig();
renderPosts();
addStatus("Ready.");
