import { useEffect, useRef } from "react";

/** 배경의 반짝이는 별 */
export function Sky() {
  const ref = useRef(null);
  useEffect(() => startSky(ref.current), []);
  return <canvas id="sky" aria-hidden="true" ref={ref} />;
}

const starColor = () => (Math.random() < 0.15 ? "#6fd6e0" : Math.random() < 0.1 ? "#ffb547" : "#e8eefc");

function startSky(canvas) {
  const brush = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stars = [];
  const fit = () => {
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * density;
    canvas.height = innerHeight * density;
    stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 4200) }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.1 * density + 0.3,
      phase: Math.random() * 6.28,
      color: starColor(),
    }));
  };
  const draw = (time) => {
    brush.clearRect(0, 0, canvas.width, canvas.height);
    stars.forEach((star) => {
      brush.globalAlpha = 0.25 + 0.3 * Math.sin(time / 1500 + star.phase);
      brush.fillStyle = star.color;
      brush.beginPath();
      brush.arc(star.x, star.y, star.r, 0, 6.28);
      brush.fill();
    });
    brush.globalAlpha = 1;
    if (!still) requestAnimationFrame(draw);
  };
  fit();
  addEventListener("resize", () => {
    fit();
    if (still) requestAnimationFrame(draw);
  });
  requestAnimationFrame(draw);
}
