const config = window.AEPPK_SUPABASE_CONFIG || {};
const setupNotice = document.querySelector("#admin-setup-notice");
const loginPanel = document.querySelector("#admin-login-panel");
const dashboard = document.querySelector("#admin-dashboard");
const loginForm = document.querySelector("#admin-login-form");
const loginMessage = document.querySelector("#admin-login-message");
const articleForm = document.querySelector("#admin-article-form");
const specialtyForm = document.querySelector("#specialty-form");
const settingForm = document.querySelector("#setting-form");
const collegeForm = document.querySelector("#college-form");
const mediaForm = document.querySelector("#media-form");
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const maxImageSize = 5 * 1024 * 1024;
const mediaBucket = "media-assets";
const newsBucket = "news-images";
const collegeSettingKeys = [
  ["hero_title", "Заголовок на главном экране"],
  ["hero_description", "Описание на главном экране"],
  ["college_title", "Заголовок информации о колледже"],
  ["college_description", "Описание колледжа"],
  ["director_title", "Заголовок блока директора"],
  ["director_name", "Имя директора"],
  ["director_role", "Должность директора"],
  ["director_text", "Обращение директора"]
];
let supabase;
let articles = [];
let specialties = [];
let settings = [];
let mediaAssets = [];
let previewObjectUrl;

function showMessage(element, message, kind = "") {
  element.textContent = message;
  element.className = `admin-message${kind ? ` admin-message--${kind}` : ""}`;
}

function setFormBusy(form, busy, text) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  if (busy) {
    button.dataset.idleText = button.textContent;
    button.textContent = text;
  } else {
    button.textContent = button.dataset.idleText || button.textContent;
    delete button.dataset.idleText;
  }
  button.disabled = busy;
}

function field(form, name) {
  return form.elements.namedItem(name);
}

function publicImageUrl(bucket, path) {
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

function clearPreview() {
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = undefined;
  document.querySelector("#admin-image-preview").hidden = true;
  document.querySelector("#admin-image-preview-img").removeAttribute("src");
  document.querySelector("#admin-image-preview-name").textContent = "";
}

function resetArticle() {
  articleForm.reset();
  field(articleForm, "id").value = "";
  clearPreview();
  document.querySelector("#admin-editor-title").textContent = "Новая новость";
  document.querySelector(".admin-save-button").textContent = "Сохранить новость";
  showMessage(document.querySelector("#admin-form-message"), "");
}

function makeActionButton(label, action, id, destructive = false) {
  const button = document.createElement("button");
  button.className = `admin-text-button${destructive ? " admin-text-button--danger" : ""}`;
  button.type = "button";
  button.dataset.action = action;
  button.dataset.id = id;
  button.textContent = label;
  return button;
}

function makeEmpty(container, message) {
  const empty = document.createElement("p");
  empty.className = "admin-empty-state";
  empty.textContent = message;
  container.append(empty);
}

function renderArticles() {
  const list = document.querySelector("#admin-article-list");
  list.replaceChildren();
  document.querySelector("#admin-article-count").textContent = String(articles.length);
  if (!articles.length) return makeEmpty(list, "Новостей пока нет. Создайте первую публикацию.");

  for (const article of articles) {
    const item = document.createElement("article");
    item.className = "admin-article-item";
    const image = document.createElement("img");
    image.className = "admin-article-item__image";
    image.src = publicImageUrl(newsBucket, article.image_path);
    image.alt = "";
    image.loading = "lazy";
    const info = document.createElement("div");
    info.className = "admin-article-item__info";
    const heading = document.createElement("h3");
    heading.textContent = article.title_ru;
    const detail = document.createElement("p");
    detail.textContent = `${article.is_published ? "Опубликована" : "Черновик"} · ${new Date(article.published_at).toLocaleDateString("ru-RU")}`;
    const actions = document.createElement("div");
    actions.className = "admin-article-item__actions";
    actions.append(makeActionButton("Изменить", "edit-news", article.id), makeActionButton("Удалить", "delete-news", article.id, true));
    info.append(heading, detail, actions);
    item.append(image, info);
    list.append(item);
  }
}

function renderRecordList(containerId, rows, title, detail, kind) {
  const list = document.querySelector(containerId);
  list.replaceChildren();
  if (!rows.length) return makeEmpty(list, "Записей пока нет.");
  for (const row of rows) {
    const item = document.createElement("article");
    item.className = "admin-record-item";
    const copy = document.createElement("div");
    copy.className = "admin-record-item__copy";
    const heading = document.createElement("h3");
    heading.textContent = title(row);
    const description = document.createElement("p");
    description.textContent = detail(row);
    const actions = document.createElement("div");
    actions.className = "admin-article-item__actions";
    actions.append(makeActionButton("Изменить", `edit-${kind}`, row.id || row.key), makeActionButton("Удалить", `delete-${kind}`, row.id || row.key, true));
    copy.append(heading, description, actions);
    item.append(copy);
    list.append(item);
  }
}

function renderSpecialties() {
  document.querySelector("#specialty-count").textContent = String(specialties.length);
  renderRecordList("#specialty-list", specialties, (row) => row.name_ru, (row) => `Порядок: ${row.sort_order} · ${row.is_published ? "Опубликована" : "Черновик"}`, "specialty");
}

function renderSettings() {
  document.querySelector("#setting-count").textContent = String(settings.length);
  renderRecordList("#setting-list", settings, (row) => row.key, (row) => row.text_ru || row.text_kz || row.text_en || "Текст не задан", "setting");
  const collegeList = document.querySelector("#college-setting-list");
  collegeList.replaceChildren();
  const collegeSettings = settings.filter((row) => collegeSettingKeys.some(([key]) => key === row.key));
  if (!collegeSettings.length) {
    makeEmpty(collegeList, "Информация пока не настроена.");
  } else {
    for (const row of collegeSettings) {
      const item = document.createElement("article");
      item.className = "admin-record-item";
      const copy = document.createElement("div");
      copy.className = "admin-record-item__copy";
      const heading = document.createElement("h3");
      heading.textContent = `${collegeSettingKeys.find(([key]) => key === row.key)[1]} · ${row.key}`;
      const detail = document.createElement("p");
      detail.textContent = row.text_ru || row.text_kz || row.text_en || "Текст не задан";
      copy.append(heading, detail);
      item.append(copy);
      collegeList.append(item);
    }
  }
  const values = new Map(settings.map((setting) => [setting.key, setting]));
  for (const [key] of collegeSettingKeys) {
    const setting = values.get(key);
    for (const lang of ["kz", "ru", "en"]) {
      const input = field(collegeForm, `${key}_${lang}`);
      if (document.activeElement !== input) input.value = setting?.[`text_${lang}`] || "";
    }
  }
}

function renderMedia() {
  const list = document.querySelector("#media-list");
  list.replaceChildren();
  document.querySelector("#media-count").textContent = String(mediaAssets.length);
  if (!mediaAssets.length) return makeEmpty(list, "Медиафайлов пока нет. Загрузите первую фотографию.");
  for (const asset of mediaAssets) {
    const item = document.createElement("article");
    item.className = "admin-media-item";
    const image = document.createElement("img");
    image.src = publicImageUrl(mediaBucket, asset.file_path);
    image.alt = asset.alt_text || "";
    image.loading = "lazy";
    const info = document.createElement("div");
    info.className = "admin-media-item__info";
    const name = document.createElement("p");
    name.textContent = asset.original_name;
    const actions = document.createElement("div");
    actions.className = "admin-article-item__actions";
    actions.append(makeActionButton("Копировать URL", "copy-media", asset.id), makeActionButton("Удалить", "delete-media", asset.id, true));
    info.append(name, actions);
    item.append(image, info);
    list.append(item);
  }
}

async function loadTable(table, columns, orderColumn, onSuccess, messageElement) {
  const message = document.querySelector(messageElement);
  showMessage(message, "Загружаем…");
  try {
    const { data, error } = await supabase.from(table).select(columns).order(orderColumn, { ascending: true });
    if (error) throw error;
    onSuccess(data || []);
    showMessage(message, "");
    return true;
  } catch (error) {
    showMessage(message, `Не удалось загрузить данные: ${error.message}`, "error");
    return false;
  }
}

async function loadArticles() {
  const message = document.querySelector("#admin-list-message");
  showMessage(message, "Загружаем новости…");
  try {
    const { data, error } = await supabase.from("news").select("id,title_kz,title_ru,title_en,excerpt_kz,excerpt_ru,excerpt_en,image_path,is_published,published_at").order("published_at", { ascending: false });
    if (error) throw error;
    articles = data || [];
    renderArticles();
    showMessage(message, "");
  } catch (error) {
    showMessage(message, `Не удалось загрузить новости: ${error.message}`, "error");
  }
}

async function loadSpecialties() {
  await loadTable("specialties", "id,name_kz,name_ru,name_en,description_kz,description_ru,description_en,sort_order,is_published", "sort_order", (data) => {
    specialties = data;
    renderSpecialties();
  }, "#specialty-list-message");
}

async function loadSettings() {
  return loadTable("site_settings", "key,text_kz,text_ru,text_en,updated_at", "key", (data) => {
    settings = data;
    renderSettings();
  }, "#setting-list-message");
}

async function loadMedia() {
  await loadTable("media_assets", "id,file_path,original_name,alt_text,mime_type,size_bytes,created_at", "created_at", (data) => {
    mediaAssets = data.reverse();
    renderMedia();
  }, "#media-list-message");
}

async function loadAll() {
  await Promise.all([loadArticles(), loadSpecialties(), loadSettings(), loadMedia()]);
}

async function isAdminUser(user) {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) throw error;
  return data === true;
}

async function showDashboard(user) {
  try {
    if (!await isAdminUser(user)) {
      await supabase.auth.signOut();
      showLogin("Доступ запрещён: у вашего аккаунта нет права администратора.");
      window.setTimeout(() => { location.replace(`${location.origin}/index.html`); }, 2500);
      return;
    }
  } catch (error) {
    showLogin(`Не удалось проверить права администратора: ${error.message}`);
    return;
  }
  loginPanel.hidden = true;
  dashboard.hidden = false;
  document.body.classList.remove("admin-login-active");
  document.querySelector("#admin-user").textContent = user.email || "Администратор";
  void loadAll();
}

function showLogin(message = "") {
  loginPanel.hidden = false;
  dashboard.hidden = true;
  document.body.classList.add("admin-login-active");
  if (message) showMessage(loginMessage, message, "error");
}

function validateImage(file) {
  if (!file) throw new Error("Выберите фотографию.");
  if (!allowedImageTypes.has(file.type)) throw new Error("Поддерживаются только файлы JPG, PNG, WebP и AVIF.");
  if (file.size > maxImageSize) throw new Error("Размер фотографии не должен превышать 5 МБ.");
}

async function uploadImage(bucket, file, prefix) {
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `${prefix}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { cacheControl: "3600", contentType: file.type, upsert: false });
  if (error) throw new Error(`Не удалось загрузить фотографию: ${error.message}`);
  return path;
}

function fillForm(form, row, names) {
  for (const name of names) field(form, name).value = row[name] ?? "";
}

function editArticle(article) {
  field(articleForm, "id").value = article.id;
  fillForm(articleForm, article, ["title_kz", "title_ru", "title_en", "excerpt_kz", "excerpt_ru", "excerpt_en"]);
  field(articleForm, "is_published").checked = article.is_published;
  field(articleForm, "image").value = "";
  const preview = document.querySelector("#admin-image-preview");
  document.querySelector("#admin-image-preview-img").src = publicImageUrl(newsBucket, article.image_path);
  document.querySelector("#admin-image-preview-name").textContent = "Текущая фотография. Выберите новый файл, чтобы заменить её.";
  preview.hidden = false;
  document.querySelector("#admin-editor-title").textContent = "Редактировать новость";
  document.querySelector(".admin-save-button").textContent = "Сохранить изменения";
  document.querySelector("[data-tab='news']").click();
  articleForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

articleForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#admin-form-message");
  showMessage(message, "");
  const formData = new FormData(articleForm);
  const id = String(formData.get("id") || "");
  const existing = articles.find((item) => item.id === id);
  const image = field(articleForm, "image").files[0];
  let uploadedPath;
  try {
    if (image) validateImage(image);
    if (!existing && !image) throw new Error("Для новой новости выберите фотографию.");
    setFormBusy(articleForm, true, "Сохраняем…");
    if (image) uploadedPath = await uploadImage(newsBucket, image, "news");
    const payload = Object.fromEntries(["title_kz", "title_ru", "title_en", "excerpt_kz", "excerpt_ru", "excerpt_en"].map((name) => [name, String(formData.get(name)).trim()]));
    payload.image_path = uploadedPath || existing?.image_path;
    payload.is_published = field(articleForm, "is_published").checked;
    if (id) payload.id = id;
    const { error } = await supabase.from("news").upsert(payload).select("id").single();
    if (error) throw error;
    let cleanupWarning = "";
    if (uploadedPath && existing) {
      const { error: removeError } = await supabase.storage.from(newsBucket).remove([existing.image_path]);
      if (removeError) cleanupWarning = `Новость сохранена, но старое фото удалить не удалось: ${removeError.message}`;
    }
    resetArticle();
    await loadArticles();
    showMessage(message, cleanupWarning || "Новость успешно сохранена.", cleanupWarning ? "error" : "success");
  } catch (error) {
    let cleanupWarning = "";
    if (uploadedPath) {
      try {
        const { error: cleanupError } = await supabase.storage.from(newsBucket).remove([uploadedPath]);
        if (cleanupError) cleanupWarning = ` Загруженное фото не удалось очистить: ${cleanupError.message}`;
      } catch (cleanupError) {
        cleanupWarning = ` Загруженное фото не удалось очистить: ${cleanupError.message}`;
      }
    }
    showMessage(message, `Не удалось сохранить новость: ${error.message}${cleanupWarning}`, "error");
  } finally {
    setFormBusy(articleForm, false);
  }
});

document.querySelector("#admin-article-list").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const article = articles.find((item) => item.id === button.dataset.id);
  if (!article) return;
  if (button.dataset.action === "edit-news") return editArticle(article);
  if (!window.confirm(`Удалить новость «${article.title_ru}»? Это действие нельзя отменить.`)) return;
  button.disabled = true;
  const message = document.querySelector("#admin-list-message");
  try {
    const { error } = await supabase.from("news").delete().eq("id", article.id);
    if (error) throw error;
    const { error: imageError } = await supabase.storage.from(newsBucket).remove([article.image_path]);
    await loadArticles();
    if (imageError) showMessage(message, `Новость удалена, но фото удалить не удалось: ${imageError.message}`, "error");
    else showMessage(message, "Новость удалена.", "success");
    if (field(articleForm, "id").value === article.id) resetArticle();
  } catch (error) {
    button.disabled = false;
    showMessage(message, `Не удалось удалить новость: ${error.message}`, "error");
  }
});

field(articleForm, "image").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    validateImage(file);
    clearPreview();
    previewObjectUrl = URL.createObjectURL(file);
    document.querySelector("#admin-image-preview-img").src = previewObjectUrl;
    document.querySelector("#admin-image-preview-name").textContent = file.name;
    document.querySelector("#admin-image-preview").hidden = false;
    showMessage(document.querySelector("#admin-form-message"), "");
  } catch (error) {
    event.target.value = "";
    showMessage(document.querySelector("#admin-form-message"), error.message, "error");
  }
});

document.querySelector("#admin-new-article").addEventListener("click", resetArticle);
document.querySelector("#specialty-reset").addEventListener("click", () => {
  specialtyForm.reset();
  field(specialtyForm, "id").value = "";
  field(specialtyForm, "sort_order").value = "0";
  field(specialtyForm, "is_published").checked = true;
  document.querySelector("#specialty-editor-title").textContent = "Новая специальность";
  showMessage(document.querySelector("#specialty-message"), "");
});

specialtyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#specialty-message");
  setFormBusy(specialtyForm, true, "Сохраняем…");
  try {
    const payload = Object.fromEntries(["name_kz", "name_ru", "name_en", "description_kz", "description_ru", "description_en"].map((name) => [name, field(specialtyForm, name).value.trim()]));
    payload.sort_order = Number(field(specialtyForm, "sort_order").value);
    payload.is_published = field(specialtyForm, "is_published").checked;
    const id = field(specialtyForm, "id").value;
    if (id) payload.id = id;
    const { error } = await supabase.from("specialties").upsert(payload);
    if (error) throw error;
    specialtyForm.reset();
    field(specialtyForm, "id").value = "";
    field(specialtyForm, "sort_order").value = "0";
    field(specialtyForm, "is_published").checked = true;
    document.querySelector("#specialty-editor-title").textContent = "Новая специальность";
    await loadSpecialties();
    showMessage(message, "Специальность сохранена.", "success");
  } catch (error) {
    showMessage(message, `Не удалось сохранить специальность: ${error.message}`, "error");
  } finally {
    setFormBusy(specialtyForm, false);
  }
});

document.querySelector("#specialty-list").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const item = specialties.find((row) => row.id === button.dataset.id);
  if (!item) return;
  if (button.dataset.action === "edit-specialty") {
    fillForm(specialtyForm, item, ["name_kz", "name_ru", "name_en", "description_kz", "description_ru", "description_en", "sort_order"]);
    field(specialtyForm, "id").value = item.id;
    field(specialtyForm, "is_published").checked = item.is_published;
    document.querySelector("#specialty-editor-title").textContent = "Изменить специальность";
    return;
  }
  if (!window.confirm(`Удалить специальность «${item.name_ru}»?`)) return;
  try {
    const { error } = await supabase.from("specialties").delete().eq("id", item.id);
    if (error) throw error;
    await loadSpecialties();
  } catch (error) {
    showMessage(document.querySelector("#specialty-list-message"), `Не удалось удалить специальность: ${error.message}`, "error");
  }
});

function settingPayloadFromForm(form, key) {
  return { key, text_kz: field(form, "text_kz").value.trim(), text_ru: field(form, "text_ru").value.trim(), text_en: field(form, "text_en").value.trim() };
}

async function saveSettings(rows, message, successText) {
  const { error } = await supabase.from("site_settings").upsert(rows, { onConflict: "key" });
  if (error) throw error;
  if (!await loadSettings()) throw new Error("Изменения сохранены, но список настроек не удалось обновить.");
  showMessage(message, successText, "success");
  window.dispatchEvent(new Event("aeppk:settings-updated"));
}

collegeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#college-message");
  setFormBusy(collegeForm, true, "Сохраняем…");
  try {
    const rows = collegeSettingKeys.map(([key]) => ({
      key,
      text_kz: field(collegeForm, `${key}_kz`).value.trim(),
      text_ru: field(collegeForm, `${key}_ru`).value.trim(),
      text_en: field(collegeForm, `${key}_en`).value.trim()
    })).filter((row) => row.text_kz || row.text_ru || row.text_en);
    if (!rows.length) throw new Error("Заполните хотя бы одно поле на любом языке.");
    await saveSettings(rows, message, "Информация о колледже сохранена.");
  } catch (error) {
    showMessage(message, `Не удалось сохранить информацию: ${error.message}`, "error");
  } finally {
    setFormBusy(collegeForm, false);
  }
});

function renderCollegeForm() {
  const container = document.querySelector("#college-settings-fields");
  container.replaceChildren();
  for (const [key, title] of collegeSettingKeys) {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "admin-language-fields admin-setting-group";
    const legend = document.createElement("legend");
    legend.textContent = title;
    fieldset.append(legend);
    for (const [lang, label] of [["kz", "Қазақша"], ["ru", "Русский"], ["en", "English"]]) {
      const wrapper = document.createElement("label");
      const caption = document.createElement("span");
      caption.textContent = label;
      const input = document.createElement("textarea");
      input.name = `${key}_${lang}`;
      input.rows = 2;
      wrapper.append(caption, input);
      fieldset.append(wrapper);
    }
    container.append(fieldset);
  }
}

settingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#setting-message");
  setFormBusy(settingForm, true, "Сохраняем…");
  try {
    await saveSettings([settingPayloadFromForm(settingForm, field(settingForm, "key").value.trim())], message, "Настройка сохранена.");
    settingForm.reset();
    field(settingForm, "key").readOnly = false;
    document.querySelector("#setting-editor-title").textContent = "Новое поле сайта";
  } catch (error) {
    showMessage(message, `Не удалось сохранить настройку: ${error.message}`, "error");
  } finally {
    setFormBusy(settingForm, false);
  }
});

document.querySelector("#setting-reset").addEventListener("click", () => {
  settingForm.reset();
  field(settingForm, "key").readOnly = false;
  document.querySelector("#setting-editor-title").textContent = "Новое поле сайта";
  showMessage(document.querySelector("#setting-message"), "");
});

document.querySelector("#setting-list").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const item = settings.find((row) => row.key === button.dataset.id);
  if (!item) return;
  if (button.dataset.action === "edit-setting") {
    field(settingForm, "key").value = item.key;
    field(settingForm, "key").readOnly = true;
    fillForm(settingForm, item, ["text_kz", "text_ru", "text_en"]);
    document.querySelector("#setting-editor-title").textContent = `Изменить: ${item.key}`;
    return;
  }
  if (!window.confirm(`Удалить настройку «${item.key}»?`)) return;
  try {
    const { error } = await supabase.from("site_settings").delete().eq("key", item.key);
    if (error) throw error;
    await loadSettings();
  } catch (error) {
    showMessage(document.querySelector("#setting-list-message"), `Не удалось удалить настройку: ${error.message}`, "error");
  }
});

mediaForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.querySelector("#media-message");
  const file = field(mediaForm, "file").files[0];
  let path;
  setFormBusy(mediaForm, true, "Загружаем…");
  try {
    validateImage(file);
    path = await uploadImage(mediaBucket, file, "uploads");
    const { error } = await supabase.from("media_assets").insert({ file_path: path, original_name: file.name, alt_text: field(mediaForm, "alt_text").value.trim(), mime_type: file.type, size_bytes: file.size });
    if (error) throw error;
    mediaForm.reset();
    await loadMedia();
    showMessage(message, "Фото загружено.", "success");
  } catch (error) {
    let cleanupWarning = "";
    if (path) {
      try {
        const { error: cleanupError } = await supabase.storage.from(mediaBucket).remove([path]);
        if (cleanupError) cleanupWarning = ` Файл не удалось очистить: ${cleanupError.message}`;
      } catch (cleanupError) {
        cleanupWarning = ` Файл не удалось очистить: ${cleanupError.message}`;
      }
    }
    showMessage(message, `Не удалось загрузить фото: ${error.message}${cleanupWarning}`, "error");
  } finally {
    setFormBusy(mediaForm, false);
  }
});

document.querySelector("#media-list").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const asset = mediaAssets.find((item) => item.id === button.dataset.id);
  if (!asset) return;
  const message = document.querySelector("#media-list-message");
  if (button.dataset.action === "copy-media") {
    try {
      await navigator.clipboard.writeText(publicImageUrl(mediaBucket, asset.file_path));
      showMessage(message, "Ссылка скопирована.", "success");
    } catch (error) {
      showMessage(message, `Не удалось скопировать ссылку: ${error.message}`, "error");
    }
    return;
  }
  if (!window.confirm(`Удалить фотографию «${asset.original_name}»?`)) return;
  try {
    const { error } = await supabase.from("media_assets").delete().eq("id", asset.id);
    if (error) throw error;
    const { error: storageError } = await supabase.storage.from(mediaBucket).remove([asset.file_path]);
    await loadMedia();
    if (storageError) showMessage(message, `Запись удалена, но файл удалить не удалось: ${storageError.message}`, "error");
    else showMessage(message, "Фото удалено.", "success");
  } catch (error) {
    showMessage(message, `Не удалось удалить фото: ${error.message}`, "error");
  }
});

document.querySelectorAll(".admin-tab").forEach((tab) => tab.addEventListener("click", () => {
  document.querySelectorAll(".admin-tab").forEach((item) => item.classList.toggle("is-active", item === tab));
  document.querySelectorAll(".admin-tab-panel").forEach((panel) => panel.classList.toggle("is-active", panel.dataset.tabPanel === tab.dataset.tab));
}));

document.querySelector("#admin-google-login").addEventListener("click", async (event) => {
  event.preventDefault();
  showMessage(loginMessage, "");
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: location.origin === "https://www.aepk.kz"
          ? "https://www.aepk.kz/admin.html"
          : `${location.origin}${location.pathname}`
      }
    });
    if (error) throw error;
  } catch (error) {
    showMessage(loginMessage, `Не удалось войти через Google: ${error.message}`, "error");
    button.disabled = false;
  }
});

document.querySelector("#admin-sign-out").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    resetArticle();
    showLogin();
  } catch (error) {
    showMessage(document.querySelector("#admin-list-message"), `Не удалось завершить сеанс: ${error.message}`, "error");
  } finally {
    button.disabled = false;
  }
});

async function initializeSupabase() {
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabase = createClient(config.url, config.anonKey);
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session?.user) await showDashboard(data.session.user);
    supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) void showDashboard(session.user);
      else showLogin();
    });
  } catch (error) {
    setupNotice.textContent = `Не удалось подключиться к Supabase: ${error.message}`;
    setupNotice.hidden = false;
  }
}

renderCollegeForm();
if (!config.url || !config.anonKey) {
  document.body.classList.add("admin-login-active");
  setupNotice.textContent = "Подключите URL проекта и публичный anon/publishable key в supabase-config.js. Секретный service_role key сюда добавлять нельзя.";
  setupNotice.hidden = false;
  loginForm.querySelectorAll("input, button").forEach((element) => { element.disabled = true; });
} else {
  void initializeSupabase();
}