"use strict";

const guide = "https://visitokinawajapan.com/plan-your-trip/recommended-trips/three-day-main-island/";
const attractions = [
  { id: "aquarium", name: "美麗海水族館", area: "本部 · 海洋生物", icon: "🐋", color: "#58deed", position: [-5.2, 2.8, -3.4], flat: [24, 36], info: "在海洋博公園看鯨鯊和鬼蝠魟，透過「黑潮之海」的大型觀景窗認識沖繩海域。", url: "https://churaumi.okinawa/en/" },
  { id: "cape", name: "萬座毛", area: "恩納 · 海岸地景", icon: "🌊", color: "#62edb8", position: [-2.3, 2.65, -6.05], flat: [43, 26], info: "沿海岬步道眺望東海。萬座毛的石灰岩海崖有一處輪廓像象鼻，是最容易辨認的地景。", url: guide },
  { id: "kouri", name: "古宇利島", area: "今歸仁 · 跨海大橋", icon: "🌉", color: "#ffe59a", position: [8.6, 2.45, -4.05], flat: [75, 32], info: "經古宇利大橋過海，從橋上欣賞淺灘的海水漸層。島上還有沙灘與心形岩。", url: "https://visitokinawajapan.com/destinations/okinawa-main-island/northern-okinawa-main-island/kouri-island/" },
  { id: "village", name: "美國村", area: "北谷 · 海濱街區", icon: "🌴", color: "#ff91ae", position: [-6.1, 2.9, 2.65], flat: [25, 64], info: "在美濱一帶沿海散步，逛彩色店鋪、餐廳和咖啡館，傍晚可留在海邊看日落。", url: guide },
  { id: "street", name: "國際通", area: "那霸 · 商店街", icon: "🏮", color: "#ffc177", position: [.05, 2.8, 3.4], flat: [48, 68], info: "走進那霸的主要商店街，沿路找沖繩小吃、伴手禮店，也可轉進巷子逛市場。", url: "https://visitokinawajapan.com/destinations/okinawa-main-island/southern-okinawa-main-island/naha/" },
  { id: "castle", name: "首里城公園", area: "首里 · 琉球王國", icon: "🏯", color: "#ff9e83", position: [5.25, 3.75, .15], flat: [72, 56], info: "沿石牆和城門認識琉球王國的歷史，從高處眺望那霸市區。", url: "https://visitokinawajapan.com/discover/world-heritage-top/shurijo-castle-park/" },
];

const byId = id => document.getElementById(id);
const port = byId("port");
const world = byId("world");
const sceneElement = byId("scene");
const guideElement = byId("guide");
const leaveButton = byId("leave");
const enterButton = byId("enter");
const enterMapButton = byId("enter-map");
const motionButton = byId("motion");
const notice = byId("arrival");
const details = byId("details");
const followButton = byId("follow");
const firstPersonButton = byId("first-person");
const timeButtons = [...document.querySelectorAll("[data-time]")];
const placeButtons = new Map();
const pins = new Map();
const visited = new Set();
let pause = matchMedia("(prefers-reduced-motion: reduce)").matches;
let entered = false;
let departing = false;
let map;
let night = false;
let noticeTimeout;
let selected = null;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

for (const place of attractions) {
  const pin = element("button", "", "map-pin");
  pin.type = "button";
  pin.setAttribute("aria-pressed", "false");
  pin.style.setProperty("--pin-color", place.color);
  pin.append(element("span", "", "pin-dot"), element("span", place.name));
  pin.addEventListener("click", () => openPlace(place, true));
  byId("pins").append(pin);
  pins.set(place.id, pin);

  const entry = element("li");
  const button = element("button", "", "place");
  button.type = "button";
  button.setAttribute("aria-pressed", "false");
  const icon = element("span", place.icon, "place-icon");
  icon.setAttribute("aria-hidden", "true");
  const text = element("span");
  text.append(element("strong", place.name), element("small", place.area));
  const check = element("span", "", "visit");
  check.setAttribute("aria-hidden", "true");
  button.append(icon, text, check);
  entry.append(button);
  byId("places").append(entry);
  button.addEventListener("click", () => openPlace(place, false));
  placeButtons.set(place.id, { button, check });
}

function announce(message) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  noticeTimeout = setTimeout(() => { notice.textContent = ""; }, 2400);
}

function refreshPlaces() {
  for (const place of attractions) {
    const { button, check } = placeButtons.get(place.id);
    button.setAttribute("aria-pressed", String(selected === place.id));
    pins.get(place.id).setAttribute("aria-pressed", String(selected === place.id));
    check.textContent = visited.has(place.id) ? "✓" : "";
  }
  byId("progress").textContent = `已探索 ${visited.size} / ${attractions.length}`;
}

function closeDetails() {
  const returnTo = placeButtons.get(selected)?.button;
  selected = null;
  details.hidden = true;
  refreshPlaces();
  map?.walker?.clearPreview();
  returnTo?.focus({ preventScroll: true });
}

function openPlace(place, fromPin) {
  if (!entered || departing) return;
  selected = place.id;
  visited.add(place.id);
  const top = element("div", "", "detail-top");
  const title = element("h3", place.name);
  title.tabIndex = -1;
  const close = element("button", "✕");
  close.type = "button";
  close.setAttribute("aria-label", "關閉景點介紹");
  close.addEventListener("click", closeDetails);
  top.append(title, close);
  const link = element("a", "查看官方旅遊資訊");
  link.href = place.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const description = element("p", place.info);
  details.replaceChildren(top, description);
  if (map?.walker) {
    const walkButton = element("button", "走到這裡", "route-button");
    walkButton.type = "button";
    walkButton.addEventListener("click", () => {
      if (departing) return;
      map.walker.goTo(place.id, place.name);
      if (matchMedia("(max-width: 720px)").matches) {
        sceneElement.scrollIntoView({ behavior: pause ? "instant" : "smooth", block: "start" });
      }
      sceneElement.focus({ preventScroll: true });
    });
    details.append(walkButton);
    map.walker.previewTo(place.id, place.name);
  }
  details.append(link);
  details.hidden = false;
  refreshPlaces();
  if (fromPin && matchMedia("(max-width: 720px)").matches) {
    guideElement.scrollIntoView({ behavior: pause ? "instant" : "smooth", block: "nearest" });
  }
  title.focus({ preventScroll: true });
}

function updateMotion() {
  document.body.classList.toggle("paused", pause);
  motionButton.textContent = pause ? "播放動畫" : "暫停動畫";
  motionButton.setAttribute("aria-pressed", String(pause));
  map?.setPause(pause);
}

function fallback() {
  sceneElement.classList.add("fallback");
  byId("map-hint").textContent = "此裝置以插畫地圖呈現，仍可點選所有景點。";
  byId("map-controls").hidden = true;
  byId("walk-pad").hidden = true;
  byId("trail-panel").hidden = true;
  for (const place of attractions) {
    const pin = pins.get(place.id);
    pin.style.left = `${place.flat[0]}%`;
    pin.style.top = `${place.flat[1]}%`;
  }
  return {
    resize() {}, action() {}, setPause() {}, setActive() {},
    setNight(value) {
      sceneElement.style.boxShadow = value ? "inset 0 0 0 100vmax #03183470" : "";
    },
    sail() { return Promise.resolve(); },
  };
}

function enterIsland(mode) {
  if (entered || departing) return;
  entered = true;
  port.hidden = true;
  world.hidden = false;
  leaveButton.hidden = false;
  if (!map) {
    try {
      map = createIsland({ sceneElement, mount: byId("render"), attractions, pins });
    } catch (error) {
      console.warn("Cannot start WebGL island:", error.message);
      byId("render").replaceChildren();
      map = fallback();
    }
  }
  map.setActive(true);
  map.setPause(pause);
  map.setNight(night);
  map.resize();
  map.walker?.returnToDock();
  changeCamera(map.walker ? mode : "home");
  map.sail(true);
  window.scrollTo(0, 0);
  byId("world-title").focus({ preventScroll: true });
  announce("已登島，可以自由探索");
}

async function exitIsland() {
  if (!entered || departing) return;
  departing = true;
  map.walker?.stop();
  announce("渡輪離島中");
  await map.sail(false);
  entered = false;
  departing = false;
  map.setActive(false);
  selected = null;
  details.hidden = true;
  refreshPlaces();
  world.hidden = true;
  port.hidden = false;
  leaveButton.hidden = true;
  window.scrollTo(0, 0);
  enterButton.focus({ preventScroll: true });
  announce("已回到碼頭，可以再次登島");
}

enterButton.addEventListener("click", () => enterIsland("first"));
enterMapButton.addEventListener("click", () => enterIsland("home"));
leaveButton.addEventListener("click", exitIsland);
motionButton.addEventListener("click", () => {
  pause = !pause;
  updateMotion();
});
for (const button of timeButtons) {
  button.addEventListener("click", () => {
    night = button.dataset.time === "night";
    for (const option of timeButtons) option.setAttribute("aria-pressed", String(option === button));
    map?.setNight(night);
  });
}
byId("map-controls").addEventListener("click", event => {
  const button = event.target.closest("[data-camera]");
  if (button) changeCamera(button.dataset.camera);
});

function changeCamera(command) {
  if (command === "follow" && followButton.getAttribute("aria-pressed") === "true") command = "home";
  if (command === "home" || command === "follow" || command === "first") {
    const first = command === "first";
    sceneElement.dataset.camera = command;
    followButton.setAttribute("aria-pressed", String(command === "follow"));
    firstPersonButton.setAttribute("aria-pressed", String(first));
    byId("world-title").textContent = first ? "島上漫步" : "沖繩全景";
    if (map?.walker) {
      sceneElement.setAttribute("aria-label", first
        ? "沖繩第一人稱場景。按住前進走路，拖曳環顧四周，點選步道也可移動。"
        : "沖繩立體地圖。拖曳轉動視角，使用方向鍵或 WASD 步行。");
      byId("map-hint").textContent = first
        ? "按住「前進」走路 · 拖曳看四周 · 點步道移動"
        : "方向鍵／WASD 步行 · 點步道前往 · 拖曳旋轉";
    }
  }
  map?.action(command);
}

const directionKeys = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", a: "left", s: "down", d: "right",
};
const heldKeys = new Map();
const walkPad = byId("walk-pad");
const padPointers = new Map();

walkPad.addEventListener("pointerdown", event => {
  const button = event.target.closest("[data-walk]");
  if (!button || !map?.walker || departing || event.button !== 0) return;
  const direction = button.dataset.walk;
  button.setPointerCapture(event.pointerId);
  padPointers.set(event.pointerId, { direction, when: performance.now() });
  map.walker.directionOn(direction);
});

function releasePad(event) {
  const press = padPointers.get(event.pointerId);
  if (!press) return;
  padPointers.delete(event.pointerId);
  map?.walker?.directionOff(press.direction);
  if (event.type === "pointerup" && performance.now() - press.when < 175 && !departing) map?.step(press.direction);
}

walkPad.addEventListener("pointerup", releasePad);
walkPad.addEventListener("pointercancel", releasePad);
walkPad.addEventListener("click", event => {
  const button = event.target.closest("[data-walk]");
  if (button && event.detail === 0 && !departing) map?.step(button.dataset.walk);
});

byId("stop-trail").addEventListener("click", () => map?.walker?.stop());
document.addEventListener("keydown", event => {
  if (event.key === "Home" && event.target === sceneElement && entered && map?.walker) {
    event.preventDefault();
    changeCamera("home");
    return;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const direction = directionKeys[key];
  if (direction && entered && !departing && map?.walker && !event.ctrlKey && !event.altKey && !event.metaKey &&
      !event.target.closest("input, textarea, select, [contenteditable=true]")) {
    event.preventDefault();
    if (!event.repeat) {
      heldKeys.set(key, direction);
      map.walker.directionOn(direction);
    }
    return;
  }
  if (event.key !== "Escape" || !entered) return;
  if (selected) closeDetails();
  else exitIsland();
});

document.addEventListener("keyup", event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const direction = heldKeys.get(key);
  heldKeys.delete(key);
  if (direction && ![...heldKeys.values()].includes(direction)) map?.walker?.directionOff(direction);
});

window.addEventListener("blur", () => {
  for (const direction of heldKeys.values()) map?.walker?.directionOff(direction);
  for (const press of padPointers.values()) map?.walker?.directionOff(press.direction);
  heldKeys.clear();
  padPointers.clear();
});
updateMotion();
