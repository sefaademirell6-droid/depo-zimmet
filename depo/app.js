const storageKey = "depo-teslim-v1";
const staffDataVersion = "personel-liste-stok-modul-2026-05-16";
const productDataVersion = "depo-urun-2026-05-16";

const todayIso = () => new Date().toISOString().slice(0, 10);
const makeId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const cloneState = (value) => JSON.parse(JSON.stringify(value));
const shouldResetStaff = () => new URLSearchParams(window.location.search).get("resetPersonel") === "1";
const shouldResetProducts = () => new URLSearchParams(window.location.search).get("resetUrun") === "1";
const shouldResetCritical = () => new URLSearchParams(window.location.search).get("resetKritik") === "1";
const units = ["Mekanik", "Elektrik", "İnşaat", "Mobilya", "Peyzaj", "Genel Kullanım"];
const buildPeople = () =>
  (window.DEFAULT_STAFF?.length
    ? window.DEFAULT_STAFF
    : [
        { tower: "Kule A", name: "Ahmet Yilmaz" },
        { tower: "Kule B", name: "Ayse Demir" },
        { tower: "Kule C", name: "Mehmet Kaya" },
        { tower: "Kule A", name: "Fatma Celik" },
      ]
  ).map((person) => ({ id: makeId(), ...person }));
const buildProducts = () =>
  (window.DEFAULT_PRODUCTS?.length
    ? window.DEFAULT_PRODUCTS
    : [
        { shelf: "R-01", unit: "Elektrik", name: "HDMI Kablo", stock: 42 },
        { shelf: "R-02", unit: "Elektrik", name: "Kumanda", stock: 18 },
        { shelf: "R-03", unit: "Elektrik", name: "Adaptör", stock: 26 },
        { shelf: "R-04", unit: "Genel Kullanım", name: "Duvar Askı Aparatı", stock: 9 },
      ]
  ).map((product) => ({ id: makeId(), unit: "Genel Kullanım", ...product }));

const defaultState = {
  staffDataVersion,
  productDataVersion,
  people: buildPeople(),
  products: buildProducts(),
  criticalStocks: [],
  deliveries: [
    {
      id: makeId(),
      tower: "Kule A",
      person: "Ahmet Yilmaz",
      brand: "Samsung",
      product: "HDMI Kablo",
      productId: "",
      stockAppliedProductId: "",
      stockAppliedQty: 0,
      quantity: 1,
      date: todayIso(),
      caseNo: "V-1001",
      signature: "",
    },
  ],
  tv: [
    {
      id: makeId(),
      tower: "Kule B",
      deliverer: "Ayse Demir",
      depotSerial: "TV-DEP-0001",
      staffSerial: "TV-PRS-0001",
    },
  ],
};

let state = loadState();
let filters = {};
let activeSignatureId = null;
let drawing = false;
let lastPoint = null;

const dom = {
  todayText: document.getElementById("todayText"),
  deliveryCount: document.getElementById("deliveryCount"),
  deliveryBody: document.getElementById("deliveryBody"),
  peopleBody: document.getElementById("peopleBody"),
  productsBody: document.getElementById("productsBody"),
  criticalBody: document.getElementById("criticalBody"),
  tvBody: document.getElementById("tvBody"),
  suggestBox: document.getElementById("suggestBox"),
  signatureDialog: document.getElementById("signatureDialog"),
  signatureCanvas: document.getElementById("signatureCanvas"),
  rightMenu: document.getElementById("rightMenu"),
  menuBackdrop: document.getElementById("menuBackdrop"),
};

function loadState() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return cloneState(defaultState);
  try {
    const loaded = { ...cloneState(defaultState), ...JSON.parse(saved) };
    if (shouldResetStaff() || loaded.staffDataVersion !== staffDataVersion) {
      loaded.people = buildPeople();
      loaded.staffDataVersion = staffDataVersion;
      localStorage.setItem(storageKey, JSON.stringify(loaded));
    }
    if (shouldResetProducts() || loaded.productDataVersion !== productDataVersion) {
      loaded.products = buildProducts();
      loaded.productDataVersion = productDataVersion;
      localStorage.setItem(storageKey, JSON.stringify(loaded));
    }
    if (shouldResetCritical()) loaded.criticalStocks = [];
    loaded.criticalStocks ||= [];
    loaded.deliveries = loaded.deliveries.map((row) => ({
      productId: "",
      stockAppliedProductId: "",
      stockAppliedQty: 0,
      ...row,
    }));
    return loaded;
  } catch {
    return cloneState(defaultState);
  }
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function normalize(value) {
  return String(value ?? "").trim().toLocaleLowerCase("tr-TR");
}

function setField(collection, id, field, value) {
  const item = state[collection].find((entry) => entry.id === id);
  if (!item) return;
  item[field] = value;
  saveState();
}

function filteredDeliveries() {
  return state.deliveries.filter((row) => {
    return Object.entries(filters).every(([key, value]) => {
      if (!value) return true;
      const compareValue = key === "liveStock" ? getProductStockText(row) : row[key];
      return normalize(compareValue).includes(normalize(value));
    });
  });
}

function renderAll() {
  renderDeliveries();
  renderPeople();
  renderProducts();
  renderCriticalStocks();
  renderTv();
}

function renderDeliveries() {
  const rows = filteredDeliveries();
  dom.deliveryCount.textContent = rows.length;
  dom.deliveryBody.innerHTML = rows
    .map(
      (row) => `
        <tr data-id="${row.id}">
          <td><input value="${escapeHtml(row.tower)}" data-delivery-field="tower" /></td>
          <td><input value="${escapeHtml(row.person)}" data-delivery-field="person" data-autocomplete="person" placeholder="Personel ara" /></td>
          <td><input value="${escapeHtml(row.brand)}" data-delivery-field="brand" placeholder="Marka" /></td>
          <td><input value="${escapeHtml(row.product)}" data-delivery-field="product" data-autocomplete="product" placeholder="Ürün ara" /></td>
          <td><span class="stock-pill ${getProductStock(row) <= 0 ? "empty" : ""}">${escapeHtml(getProductStockText(row))}</span></td>
          <td><input class="number-cell" type="number" min="1" value="${escapeHtml(row.quantity)}" data-delivery-field="quantity" /></td>
          <td><input type="date" value="${escapeHtml(row.date)}" data-delivery-field="date" /></td>
          <td><input value="${escapeHtml(row.caseNo)}" data-delivery-field="caseNo" placeholder="Vaka no" /></td>
          <td class="signature-cell">
            <button class="signature-preview" data-action="sign" type="button">
              ${row.signature ? `<img src="${row.signature}" alt="İmza" />` : "İmza ekle"}
            </button>
          </td>
          <td>
            <div class="row-actions">
              <button class="small-button sign" data-action="sign" type="button">İmza</button>
              <button class="small-button delete" data-action="delete-delivery" type="button">Sil</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");
}

function renderPeople() {
  dom.peopleBody.innerHTML = state.people
    .map(
      (person) => `
        <tr data-id="${person.id}">
          <td><input value="${escapeHtml(person.tower)}" data-person-field="tower" /></td>
          <td><input value="${escapeHtml(person.name)}" data-person-field="name" /></td>
          <td><button class="small-button delete" data-action="delete-person" type="button">Sil</button></td>
        </tr>
      `
    )
    .join("");
}

function renderProducts() {
  dom.productsBody.innerHTML = state.products
    .map(
      (product) => `
        <tr data-id="${product.id}">
          <td><input value="${escapeHtml(product.shelf)}" data-product-field="shelf" /></td>
          <td>
            <select data-product-field="unit">
              ${units
                .map(
                  (unit) =>
                    `<option value="${escapeHtml(unit)}" ${unit === (product.unit || "Genel Kullanım") ? "selected" : ""}>${escapeHtml(unit)}</option>`
                )
                .join("")}
            </select>
          </td>
          <td><input value="${escapeHtml(product.name)}" data-product-field="name" /></td>
          <td><input type="number" min="0" value="${escapeHtml(product.stock)}" data-product-field="stock" /></td>
          <td><button class="small-button delete" data-action="delete-product" type="button">Sil</button></td>
        </tr>
      `
    )
    .join("");
}

function renderCriticalStocks() {
  dom.criticalBody.innerHTML = state.criticalStocks
    .map((critical) => {
      const product = findProductByCritical(critical);
      const currentStock = product ? product.stock : "";
      const isCritical = product && Number(product.stock || 0) <= Number(critical.threshold || 0);
      return `
        <tr data-id="${critical.id}">
          <td><input value="${escapeHtml(critical.productName)}" data-critical-field="productName" data-autocomplete="critical-product" placeholder="Stok adı ara" /></td>
          <td><input type="number" min="0" value="${escapeHtml(critical.threshold)}" data-critical-field="threshold" /></td>
          <td><span class="stock-pill ${isCritical ? "empty" : ""}">${escapeHtml(currentStock)}</span></td>
          <td>${critical.alerted ? "Uyarı gönderildi" : "Bekliyor"}</td>
          <td>
            <div class="row-actions">
              <button class="small-button" data-action="reset-critical" type="button">Sıfırla</button>
              <button class="small-button delete" data-action="delete-critical" type="button">Sil</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderTv() {
  dom.tvBody.innerHTML = state.tv
    .map(
      (tv) => `
        <tr data-id="${tv.id}">
          <td><input value="${escapeHtml(tv.tower)}" data-tv-field="tower" /></td>
          <td><input value="${escapeHtml(tv.deliverer)}" data-tv-field="deliverer" data-autocomplete="person" placeholder="Teslim eden ara" /></td>
          <td><input value="${escapeHtml(tv.depotSerial)}" data-tv-field="depotSerial" /></td>
          <td><input value="${escapeHtml(tv.staffSerial)}" data-tv-field="staffSerial" /></td>
          <td><button class="small-button delete" data-action="delete-tv" type="button">Sil</button></td>
        </tr>
      `
    )
    .join("");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function addDelivery() {
  state.deliveries.unshift({
    id: makeId(),
    tower: "",
    person: "",
    brand: "",
    product: "",
    productId: "",
    stockAppliedProductId: "",
    stockAppliedQty: 0,
    quantity: 1,
    date: todayIso(),
    caseNo: "",
    signature: "",
  });
  saveState();
  renderDeliveries();
}

function showView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active-view"));
  document.getElementById(`${viewName}View`).classList.add("active-view");
  document.querySelectorAll(".rail-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewName);
  });
  hideSuggestBox();
}

function openMenu() {
  dom.rightMenu.hidden = false;
  dom.menuBackdrop.hidden = false;
}

function closeMenu() {
  dom.rightMenu.hidden = true;
  dom.menuBackdrop.hidden = true;
}

function handleAutocomplete(input) {
  const type = input.dataset.autocomplete;
  const value = normalize(input.value);
  const list =
    type === "person"
      ? state.people.filter((person) => normalize(person.name).includes(value) || normalize(person.tower).includes(value))
      : state.products.filter(
          (product) =>
            normalize(product.name).includes(value) ||
            normalize(product.shelf).includes(value) ||
            normalize(product.unit || "Genel Kullanım").includes(value)
        );

  const limited = list.slice(0, 8);
  if (!limited.length) {
    hideSuggestBox();
    return;
  }

  const rect = input.getBoundingClientRect();
  dom.suggestBox.style.left = `${rect.left}px`;
  dom.suggestBox.style.top = `${rect.bottom + 6}px`;
  dom.suggestBox.style.width = `${Math.max(rect.width, 280)}px`;
  dom.suggestBox.innerHTML = limited
    .map((item) => {
      const primary = type === "person" ? item.name : item.name;
      const secondary = type === "person" ? item.tower : `${item.shelf} · ${item.unit || "Genel Kullanım"} · Stok: ${item.stock}`;
      const suggestType = type === "critical-product" ? "critical-product" : type;
      return `<div class="suggest-option" data-suggest-id="${item.id}" data-suggest-type="${suggestType}">
        <span>${escapeHtml(primary)}</span><small>${escapeHtml(secondary)}</small>
      </div>`;
    })
    .join("");
  dom.suggestBox.hidden = false;
  dom.suggestBox.dataset.targetRow = input.closest("tr")?.dataset.id ?? "";
  dom.suggestBox.dataset.targetField = input.dataset.deliveryField || input.dataset.tvField || input.dataset.criticalField || "";
}

function chooseSuggestion(option) {
  const type = option.dataset.suggestType;
  const id = option.dataset.suggestId;
  const rowId = dom.suggestBox.dataset.targetRow;
  const field = dom.suggestBox.dataset.targetField;
  const delivery = state.deliveries.find((row) => row.id === rowId);
  const tv = state.tv.find((row) => row.id === rowId);
  const critical = state.criticalStocks.find((row) => row.id === rowId);

  if (type === "person") {
    const person = state.people.find((entry) => entry.id === id);
    if (delivery && person) {
      delivery.person = person.name;
      delivery.tower = person.tower;
      delivery.date = delivery.date || todayIso();
    }
    if (tv && person) {
      tv.deliverer = person.name;
      tv.tower = person.tower;
    }
  }

  if (type === "product" && delivery) {
    const product = state.products.find((entry) => entry.id === id);
    if (product) {
      delivery.product = product.name;
      delivery.productId = product.id;
      applyStockForDelivery(delivery);
    }
  }

  if (type === "critical-product" && critical) {
    const product = state.products.find((entry) => entry.id === id);
    if (product) {
      critical.productName = product.name;
      critical.productId = product.id;
      critical.alerted = false;
    }
  }

  checkCriticalStocks();
  saveState();
  hideSuggestBox();
  renderAll();
}

function findProductForDelivery(row) {
  return state.products.find((product) => product.id === row.productId) || state.products.find((product) => normalize(product.name) === normalize(row.product));
}

function findProductByCritical(critical) {
  return (
    state.products.find((product) => product.id === critical.productId) ||
    state.products.find((product) => normalize(product.name) === normalize(critical.productName))
  );
}

function getProductStock(row) {
  const product = findProductForDelivery(row);
  return product ? Number(product.stock || 0) : 0;
}

function getProductStockText(row) {
  const product = findProductForDelivery(row);
  return product ? product.stock : "";
}

function restoreAppliedStock(row) {
  if (!row.stockAppliedProductId || !Number(row.stockAppliedQty)) return;
  const oldProduct = state.products.find((product) => product.id === row.stockAppliedProductId);
  if (oldProduct) oldProduct.stock = Number(oldProduct.stock || 0) + Number(row.stockAppliedQty || 0);
  row.stockAppliedProductId = "";
  row.stockAppliedQty = 0;
}

function applyStockForDelivery(row) {
  const quantity = Math.max(0, Number(row.quantity || 0));
  const product = findProductForDelivery(row);
  const targetProductId = product?.id || "";

  if (!targetProductId || !quantity) {
    restoreAppliedStock(row);
    row.productId = targetProductId;
    return;
  }

  if (row.stockAppliedProductId && row.stockAppliedProductId !== targetProductId) {
    restoreAppliedStock(row);
  }

  const previousQty = row.stockAppliedProductId === targetProductId ? Number(row.stockAppliedQty || 0) : 0;
  const delta = quantity - previousQty;
  product.stock = Number(product.stock || 0) - delta;
  row.productId = targetProductId;
  row.stockAppliedProductId = targetProductId;
  row.stockAppliedQty = quantity;
}

function checkCriticalStocks() {
  const triggered = [];
  state.criticalStocks.forEach((critical) => {
    const product = findProductByCritical(critical);
    if (!product) return;
    critical.productId = product.id;
    const threshold = Number(critical.threshold || 0);
    if (!critical.alerted && Number(product.stock || 0) <= threshold) {
      critical.alerted = true;
      triggered.push(`${product.name}: stok ${product.stock}, kritik ${threshold}`);
    }
  });
  if (triggered.length) {
    window.alert(`Kritik stok uyarısı:\n${triggered.join("\n")}`);
  }
}

function hideSuggestBox() {
  dom.suggestBox.hidden = true;
  dom.suggestBox.innerHTML = "";
}

function openSignature(rowId) {
  activeSignatureId = rowId;
  clearCanvas();
  const row = state.deliveries.find((delivery) => delivery.id === rowId);
  if (row?.signature) {
    const image = new Image();
    image.onload = () => getCtx().drawImage(image, 0, 0, dom.signatureCanvas.width, dom.signatureCanvas.height);
    image.src = row.signature;
  }
  dom.signatureDialog.showModal();
}

function getCtx() {
  const ctx = dom.signatureCanvas.getContext("2d");
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#172033";
  return ctx;
}

function canvasPoint(event) {
  const rect = dom.signatureCanvas.getBoundingClientRect();
  const source = event.touches?.[0] ?? event;
  return {
    x: ((source.clientX - rect.left) / rect.width) * dom.signatureCanvas.width,
    y: ((source.clientY - rect.top) / rect.height) * dom.signatureCanvas.height,
  };
}

function startDraw(event) {
  event.preventDefault();
  drawing = true;
  lastPoint = canvasPoint(event);
}

function draw(event) {
  if (!drawing) return;
  event.preventDefault();
  const point = canvasPoint(event);
  const ctx = getCtx();
  ctx.beginPath();
  ctx.moveTo(lastPoint.x, lastPoint.y);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();
  lastPoint = point;
}

function stopDraw() {
  drawing = false;
  lastPoint = null;
}

function clearCanvas() {
  dom.signatureCanvas.getContext("2d").clearRect(0, 0, dom.signatureCanvas.width, dom.signatureCanvas.height);
}

function saveSignature() {
  const row = state.deliveries.find((delivery) => delivery.id === activeSignatureId);
  if (!row) return;
  row.signature = dom.signatureCanvas.toDataURL("image/png");
  saveState();
  dom.signatureDialog.close();
  renderDeliveries();
}

function exportCsv() {
  const headers = ["Kule", "Personel Adi", "Marka", "Urun", "Adet", "Teslim Tarihi", "Vaka No", "Imza Var"];
  const lines = filteredDeliveries().map((row) =>
    [row.tower, row.person, row.brand, row.product, row.quantity, row.date, row.caseNo, row.signature ? "Evet" : "Hayir"]
      .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
      .join(",")
  );
  const blob = new Blob([[headers.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `depo-teslim-${todayIso()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

document.getElementById("todayText").textContent = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "full",
}).format(new Date());

document.addEventListener("click", (event) => {
  const railButton = event.target.closest(".rail-button");
  if (railButton) showView(railButton.dataset.view);

  const menuChoice = event.target.closest("[data-menu-view]");
  if (menuChoice) {
    showView(menuChoice.dataset.menuView);
    closeMenu();
  }

  const actionButton = event.target.closest("[data-action]");
  if (actionButton) {
    const rowId = actionButton.closest("tr")?.dataset.id;
    const action = actionButton.dataset.action;
    if (action === "sign") openSignature(rowId);
    if (action === "delete-delivery") {
      const row = state.deliveries.find((entry) => entry.id === rowId);
      if (row) restoreAppliedStock(row);
      state.deliveries = state.deliveries.filter((row) => row.id !== rowId);
    }
    if (action === "delete-person") state.people = state.people.filter((row) => row.id !== rowId);
    if (action === "delete-product") state.products = state.products.filter((row) => row.id !== rowId);
    if (action === "delete-critical") state.criticalStocks = state.criticalStocks.filter((row) => row.id !== rowId);
    if (action === "reset-critical") {
      const critical = state.criticalStocks.find((row) => row.id === rowId);
      if (critical) critical.alerted = false;
      checkCriticalStocks();
    }
    if (action === "delete-tv") state.tv = state.tv.filter((row) => row.id !== rowId);
    if (action.startsWith("delete") || action === "reset-critical") {
      saveState();
      renderAll();
    }
  }

  const suggestion = event.target.closest(".suggest-option");
  if (suggestion) chooseSuggestion(suggestion);
  if (!event.target.closest(".suggest-box") && !event.target.closest("[data-autocomplete]")) hideSuggestBox();
});

document.addEventListener("input", (event) => {
  handleValueChange(event);
});

document.addEventListener("change", (event) => {
  handleValueChange(event);
});

function handleValueChange(event) {
  const input = event.target;
  const rowId = input.closest("tr")?.dataset.id;

  if (input.dataset.filter) {
    filters[input.dataset.filter] = input.value;
    renderDeliveries();
    return;
  }

  if (input.dataset.deliveryField) {
    const row = state.deliveries.find((entry) => entry.id === rowId);
    if (row) {
      const field = input.dataset.deliveryField;
      if (field === "product") {
        row.product = input.value;
        row.productId = "";
      } else {
        row[field] = input.value;
      }
      if (field === "product" || field === "quantity") {
        applyStockForDelivery(row);
        checkCriticalStocks();
        renderProducts();
        renderCriticalStocks();
      }
    }
    saveState();
  }

  if (input.dataset.personField) setField("people", rowId, input.dataset.personField, input.value);
  if (input.dataset.productField) setField("products", rowId, input.dataset.productField, input.value);
  if (input.dataset.criticalField) {
    const row = state.criticalStocks.find((entry) => entry.id === rowId);
    if (row) {
      const field = input.dataset.criticalField;
      row[field] = field === "threshold" ? Number(input.value || 0) : input.value;
      if (field === "productName") {
        const product = state.products.find((entry) => normalize(entry.name) === normalize(input.value));
        row.productId = product?.id || "";
      }
      row.alerted = false;
      checkCriticalStocks();
      saveState();
      renderCriticalStocks();
    }
  }
  if (input.dataset.tvField) {
    const row = state.tv.find((entry) => entry.id === rowId);
    if (row) row[input.dataset.tvField] = input.value;
    saveState();
  }

  if (input.dataset.autocomplete) handleAutocomplete(input);
}

document.addEventListener("focusin", (event) => {
  if (event.target.dataset.autocomplete) handleAutocomplete(event.target);
});

document.getElementById("addDeliveryBtn").addEventListener("click", addDelivery);
document.getElementById("exportBtn").addEventListener("click", exportCsv);
document.getElementById("menuToggleBtn").addEventListener("click", openMenu);
document.getElementById("menuCloseBtn").addEventListener("click", closeMenu);
document.getElementById("menuBackdrop").addEventListener("click", closeMenu);
document.getElementById("clearFiltersBtn").addEventListener("click", () => {
  filters = {};
  document.querySelectorAll("[data-filter]").forEach((input) => (input.value = ""));
  renderDeliveries();
});

document.getElementById("addPersonBtn").addEventListener("click", () => {
  state.people.unshift({ id: makeId(), tower: "", name: "" });
  saveState();
  renderPeople();
});

document.getElementById("addProductBtn").addEventListener("click", () => {
  state.products.unshift({ id: makeId(), shelf: "", unit: "Genel Kullanım", name: "", stock: 0 });
  saveState();
  renderProducts();
});

document.getElementById("addCriticalBtn").addEventListener("click", () => {
  state.criticalStocks.unshift({ id: makeId(), productId: "", productName: "", threshold: 0, alerted: false });
  saveState();
  renderCriticalStocks();
});

document.getElementById("addTvBtn").addEventListener("click", () => {
  state.tv.unshift({ id: makeId(), tower: "", deliverer: "", depotSerial: "", staffSerial: "" });
  saveState();
  renderTv();
});

document.getElementById("clearSignatureBtn").addEventListener("click", clearCanvas);
document.getElementById("saveSignatureBtn").addEventListener("click", saveSignature);

["mousedown", "touchstart"].forEach((eventName) => dom.signatureCanvas.addEventListener(eventName, startDraw));
["mousemove", "touchmove"].forEach((eventName) => dom.signatureCanvas.addEventListener(eventName, draw));
["mouseup", "mouseleave", "touchend", "touchcancel"].forEach((eventName) => dom.signatureCanvas.addEventListener(eventName, stopDraw));

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

renderAll();
