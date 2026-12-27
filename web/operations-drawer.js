export function setupOperationsDrawer() {
  const drawer = document.querySelector("#ops-drawer");
  const panel = document.querySelector("#operations-panel");
  const edge = document.querySelector("#ops-edge");
  const grip = document.querySelector("#ops-top-grip");
  const toggle = document.querySelector("#toggle-ops-btn");
  const main = drawer.parentElement;
  let collapsed = window.matchMedia("(max-width: 720px)").matches;
  let ignoreEdgeClick = false;

  function show(open) {
    collapsed = !open;
    drawer.classList.toggle("is-collapsed", collapsed);
    panel.hidden = collapsed;
    const label = open ? "Collapse operations feed" : "Expand operations feed";
    for (const button of [edge, toggle]) {
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute("aria-controls", panel.id);
      button.setAttribute("aria-label", label);
    }
    edge.title = label + " · Drag to change width";
  }

  function setWidth(width) {
    drawer.style.setProperty("--feed-width", Math.max(220, width) + "px");
  }

  function setHeight(height) {
    const full = height >= main.clientHeight - 12;
    drawer.classList.toggle("is-short", !full);
    drawer.style.setProperty("--feed-height", full ? "100%" : Math.max(140, height) + "px");
  }

  // Capture the pointer so a fast drag can cross the map or leave the handle.
  function enableDrag(handle, horizontal) {
    let drag;
    handle.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      if (horizontal) ignoreEdgeClick = false;
      drag = {
        pointer: event.pointerId, x: event.clientX, y: event.clientY,
        width: drawer.offsetWidth, height: drawer.offsetHeight,
        distance: 0, moved: false
      };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.pointer) return;
      const delta = horizontal ? drag.x - event.clientX : drag.y - event.clientY;
      if (!drag.moved && Math.abs(delta) < 4) return;
      drag.moved = true;
      drag.distance = delta;
      if (horizontal) {
        const width = drag.width + delta;
        if (width < 100) show(false);
        else {
          show(true);
          setWidth(width);
        }
      } else {
        setHeight(drag.height + delta);
      }
    });
    handle.addEventListener("pointerup", event => {
      if (!drag || event.pointerId !== drag.pointer) return;
      if (horizontal) ignoreEdgeClick = drag.moved;
      else if (drag.moved && drag.height + drag.distance < 75) {
        setHeight(drag.height);
        show(false);
        edge.focus();
      }
      drag = null;
    });
    handle.addEventListener("lostpointercapture", () => { drag = null; });
  }

  enableDrag(edge, true);
  enableDrag(grip, false);
  edge.addEventListener("click", event => {
    if (!ignoreEdgeClick || event.detail === 0) show(collapsed);
  });
  toggle.addEventListener("click", () => show(collapsed));
  edge.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    if (collapsed) {
      if (event.key === "ArrowLeft") show(true);
    } else if (event.key === "ArrowRight" && drawer.offsetWidth <= 220) {
      show(false);
    } else {
      setWidth(drawer.offsetWidth + (event.key === "ArrowLeft" ? 32 : -32));
    }
  });
  grip.addEventListener("keydown", event => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") setHeight(140);
    else if (event.key === "End") setHeight(main.clientHeight);
    else setHeight(drawer.offsetHeight + (event.key === "ArrowUp" ? 32 : -32));
  });
  const observer = new ResizeObserver(() => {
    if (main.clientHeight) grip.setAttribute("aria-valuenow", String(Math.round(100 * drawer.offsetHeight / main.clientHeight)));
  });
  observer.observe(drawer);
  observer.observe(main);
  show(!collapsed);
}
