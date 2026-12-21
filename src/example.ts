export const EXAMPLE = `// controls-sim v1
scene.enclosure({ width: "90mm", height: "50mm", radius: "4mm", color: "#222" });

const main = scene.display({
  x: "10mm", y: "10mm",
  diagonal: "0.96in", resolution: [128, 64],
  colors: "oled-blue",
});
const ok = scene.button({ x: "50mm", y: "15mm", shape: "round", size: "8mm", color: "red" });
const temp = scene.encoder({ x: "70mm", y: "25mm", size: "15mm", color: "#888" });

let target = 21;

// Shown on the display from milestone 3
main.draw((d) => {
  d.text(0, 0, "Living room", { font: "small" });
  d.line(0, 12, d.width - 1, 12);
  d.icon(4, 20, "mdi:thermometer", { size: 24 });
  d.text(34, 24, \`\${target}°C\`, { font: "large" });
});

temp.onTurn((delta) => { target += delta; }); // from milestone 5
`
