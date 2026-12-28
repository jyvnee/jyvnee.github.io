const favicon = document.querySelector('link[rel="icon"]');
if (favicon) {
  const avatar = new Image();
  avatar.crossOrigin = "anonymous";
  avatar.addEventListener("load", () => {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context?.roundRect) return;

    const crop = Math.min(avatar.naturalWidth, avatar.naturalHeight);
    const left = (avatar.naturalWidth - crop) / 2;
    const top = (avatar.naturalHeight - crop) / 2;
    context.roundRect(0, 0, size, size, 16);
    context.clip();
    context.drawImage(avatar, left, top, crop, crop, 0, 0, size, size);
    favicon.href = canvas.toDataURL("image/png");
  }, { once: true });
  avatar.src = favicon.href;
}

const input = document.getElementById("search-input");
const clearSearch = input?.form?.querySelector(".search-clear");
if (clearSearch) {
  clearSearch.hidden = false;
  clearSearch.addEventListener("click", () => {
    input.value = "";
    input.focus();
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const archive = document.getElementById("archive");

if (archive) {
  const params = new URLSearchParams(location.search);
  const category = params.get("category");
  const filters = [...archive.querySelectorAll(".filters a")];
  const selectedCategory = filters.find((link) =>
    link.dataset.category === category && link.dataset.categoryPath === params.get("path")
  );
  const categoryPath = selectedCategory ? JSON.parse(selectedCategory.dataset.categoryPath) : null;
  const tag = params.get("tag");
  const heading = document.getElementById("archive-title");
  const count = document.getElementById("post-count");
  const status = document.getElementById("post-status");
  const fold = (text) => text.normalize("NFKC").toLowerCase();
  const posts = [...archive.querySelectorAll("[data-url]")].map((row) => ({
    row,
    title: row.querySelector("h2").textContent,
    categories: JSON.parse(row.dataset.categories) || [],
    tags: JSON.parse(row.dataset.tags) || [],
  }));
  let index;
  let latest = 0;

  input.value = params.get("q") ?? "";
  for (const link of filters) {
    const active = category
      ? (selectedCategory ? link === selectedCategory : link.dataset.category === category)
      : tag
        ? link.dataset.tag === tag
        : "all" in link.dataset;
    if (active) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }

  async function filter() {
    const version = ++latest;
    const query = input.value.trim();
    const words = fold(query).split(/\s+/).filter(Boolean);
    const needsIndex = words.length > 0 && posts.length > 0;
    if (needsIndex && !index) {
      index = fetch(archive.dataset.searchIndex)
        .then((res) => {
          if (!res.ok) throw new Error("Search index unavailable");
          return res.json();
        })
        .then((rows) => new Map(rows.map(({url, text}) => [url, text])))
        .catch(() => null);
    }
    const bodies = needsIndex ? await index : null;
    if (version !== latest) return;

    let matches = 0;
    for (const {row, title, categories, tags} of posts) {
      const haystack = fold([title, ...categories, ...tags, bodies?.get(row.dataset.url) ?? ""].join(" "));
      const matchesCategory = categoryPath
        ? categoryPath.every((name, level) => categories[level] === name)
        : !category || categories.includes(category);
      const visible = matchesCategory
        && (!tag || tags.includes(tag))
        && words.every((word) => haystack.includes(word));
      row.hidden = !visible;
      if (visible) matches++;
    }

    heading.textContent = query ? "검색 결과" : category ?? tag ?? "전체 글";
    count.textContent = matches;
    count.setAttribute("aria-label", "글 " + matches + "개");
    status.hidden = matches > 0 && (!needsIndex || bodies !== null);
    status.textContent = !posts.length ? "아직 발행된 글이 없습니다."
      : needsIndex && bodies === null ? "본문 검색을 사용할 수 없어 제목과 분류만 검색했습니다."
      : "조건에 맞는 글이 없습니다.";
  }

  function updateSearch() {
    const url = new URL(location.href);
    const query = input.value.trim();
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
    filter();
  }

  document.getElementById("blog-search").addEventListener("submit", (event) => {
    event.preventDefault();
    updateSearch();
  });
  input.addEventListener("input", updateSearch);
  filter();
}

const contents = document.querySelector(".contents");
if (contents) {
  const headings = document.querySelectorAll(".prose h2, .prose h3, .prose h4");
  const list = contents.querySelector("ul");
  for (const heading of headings) {
    const label = heading.textContent.trim();
    if (!label) continue;
    if (!heading.id) {
      const slug = label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
      const base = "heading-" + (slug || "section");
      let id = base;
      for (let number = 2; document.getElementById(id); number++) id = base + "-" + number;
      heading.id = id;
    }
    const item = document.createElement("li");
    if (heading.tagName !== "H2") item.classList.add("subheading");
    const link = document.createElement("a");
    link.href = "#" + encodeURIComponent(heading.id);
    link.textContent = label;
    item.append(link);
    list.append(item);
  }
  contents.querySelector("details").open = window.matchMedia("(min-width: 56rem)").matches;
  contents.hidden = !list.children.length;
}

const codeSamples = document.querySelectorAll(".prose pre > code");
if (codeSamples.length && navigator.clipboard?.writeText) {
  const announcement = document.createElement("span");
  announcement.className = "visually-hidden";
  announcement.setAttribute("role", "status");
  document.querySelector(".prose").append(announcement);

  for (const code of codeSamples) {
    const pre = code.parentElement;
    const block = document.createElement("div");
    block.className = "copyable-code";
    const button = document.createElement("button");
    button.className = "copy-code";
    button.type = "button";
    button.title = "코드 복사";
    button.setAttribute("aria-label", "코드 복사");
    const icon = document.createElement("span");
    icon.className = "copy-code-icon";
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
    pre.before(block);
    block.append(button, pre);

    let resetIcon;
    button.addEventListener("click", async () => {
      clearTimeout(resetIcon);
      announcement.textContent = "";
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.dataset.state = "copied";
        announcement.textContent = "코드를 복사했습니다.";
      } catch {
        button.dataset.state = "failed";
        announcement.textContent = "코드를 복사하지 못했습니다.";
      }
      resetIcon = setTimeout(() => { delete button.dataset.state; }, 2000);
    });
  }
}
