const selectionButton = document.querySelector("#return-to-selection");
selectionButton.addEventListener("click", () => window.location.replace("../index.html"));
for (const type of ["keydown", "keyup"]) {
  selectionButton.addEventListener(type, (event) => {
    if (event.code === "Space") event.stopPropagation();
  });
}

if (new URLSearchParams(window.location.search).get("start") === "1") {
  document.querySelector("#start").click();
}
