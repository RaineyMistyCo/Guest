(() => {
  const menu = document.querySelector("details");
  if (location.hostname.endsWith(".cn.raineymisty.com")) {
    menu.querySelector("a").href = "https://cn.raineymisty.com/";
  }
  document.addEventListener("click", event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
})();
