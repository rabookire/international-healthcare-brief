const classic =
  new URLSearchParams(location.search).get("reader") === "classic";
if (
  classic &&
  !["care", "activity", "sources"].includes(document.body.dataset.page)
) {
  document.querySelector('link[href$="desk.css"]')?.remove();
  for (const name of ["styles", "reader"]) {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = document.body.dataset.root + "assets/" + name + ".css";
    document.head.append(sheet);
  }
  import("./app.mjs");
} else {
  import("./desk.mjs").catch(() => {
    const main = document.getElementById("main");
    main.innerHTML =
      '<section class="load-failure"><h1>Reader unavailable</h1><p>The application could not load.</p><button class="primary">Reload</button></section>';
    main
      .querySelector("button")
      .addEventListener("click", () => location.reload());
  });
}
