import type { Map as MapLibreMap } from 'maplibre-gl';

interface Star {
  /** Posição em fração do campo, de 0 a 1. */
  x: number;
  y: number;
  radius: number;
  /** Brilho de base; o piscar oscila em volta dele. */
  alpha: number;
  /** Defasagem para as estrelas não piscarem todas juntas. */
  phase: number;
  /**
   * Camada de profundidade, de 0 (fundo) a 1 (frente).
   *
   * É o que cria o paralaxe: as da frente se deslocam mais que as do fundo
   * quando o globo gira, e é esse descompasso que dá sensação de distância.
   */
  depth: number;
}

const STAR_COUNT = 900;

/** Quanto o campo se desloca, em pixels, entre um extremo e outro do giro. */
const PARALLAX = 60;

/**
 * Gerador determinístico.
 *
 * Com `Math.random()` o céu se redesenharia diferente a cada recarga; a
 * constelação fixa faz o site ter sempre a mesma cara.
 */
function seededRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function createStars(): Star[] {
  const random = seededRandom(20260731);

  return Array.from({ length: STAR_COUNT }, () => {
    const depth = random();

    return {
      x: random(),
      y: random(),
      // As da frente são um pouco maiores e mais brilhantes.
      radius: 0.4 + depth * 1.1,
      alpha: 0.35 + depth * 0.5,
      phase: random() * Math.PI * 2,
      depth,
    };
  });
}

/**
 * Raio do planeta na tela, em pixels.
 *
 * Na projeção esférica o mundo inteiro dá a volta na circunferência do globo,
 * então o raio sai do tamanho do mundo naquele zoom dividido por 2π. É o que
 * permite alinhar o brilho exatamente com a borda do planeta em qualquer
 * aproximação, sem medir pixels.
 */
function globeRadius(zoom: number): number {
  return (512 * Math.pow(2, zoom)) / (2 * Math.PI);
}

/**
 * Brilho de atmosfera em volta do planeta.
 *
 * A atmosfera do MapLibre pinta só uma borda fina; o halo aberto que dá a
 * sensação de planeta iluminado no espaço é este degradê. Vai neste canvas
 * porque ele está atrás do mapa: o próprio globo cobre o miolo do degradê e
 * sobra exatamente o anel de luz ao redor.
 */
function drawGlow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  zoom: number,
): void {
  const radius = globeRadius(zoom);
  const outer = radius * 1.6;

  // Passado o zoom em que o planeta já não cabe na tela, não há borda para
  // iluminar — e o halo viraria uma mancha azul sobre o mapa.
  if (radius > Math.max(width, height)) {
    return;
  }

  ctx.save();
  ctx.translate(width / 2, height / 2);

  const glow = ctx.createRadialGradient(0, 0, radius * 0.85, 0, 0, outer);
  glow.addColorStop(0, 'rgba(96, 173, 255, 0.55)');
  glow.addColorStop(0.25, 'rgba(70, 140, 235, 0.3)');
  glow.addColorStop(0.6, 'rgba(40, 90, 180, 0.12)');
  glow.addColorStop(1, 'rgba(20, 40, 90, 0)');

  ctx.globalAlpha = 1;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, outer, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Céu estrelado atrás do globo.
 *
 * O MapLibre 6 não tem estrelas — a especificação de céu dele só define
 * cores. Como o espaço ao redor do globo é transparente (quem pinta o fundo é
 * o `body`), dá para colocar um canvas atrás do mapa e desenhar ali.
 *
 * As estrelas acompanham a navegação: giram com o mapa, deslocam-se em
 * paralaxe conforme o globo roda e afastam-se levemente ao aproximar o zoom.
 * Devolve a função que desmonta tudo.
 */
export function createStarfield(
  map: MapLibreMap,
  container: HTMLElement,
): () => void {
  const parent = container.parentElement ?? container;
  const canvas = document.createElement('canvas');
  canvas.className = 'app__stars';
  canvas.setAttribute('aria-hidden', 'true');
  parent.insertBefore(canvas, container);

  const context = canvas.getContext('2d');

  if (!context) {
    canvas.remove();
    return () => undefined;
  }

  const ctx = context;

  const stars = createStars();
  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  let width = 0;
  let height = 0;
  let frame = 0;

  function resize(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = parent.clientWidth;
    height = parent.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function draw(time: number): void {
    const center = map.getCenter();
    const zoom = map.getZoom();
    const bearing = map.getBearing();

    // Seno da longitude e da latitude em vez do valor cru: o deslocamento
    // fica contínuo e limitado, sem o salto que apareceria ao cruzar o
    // meridiano de 180°.
    const shiftX = Math.sin((center.lng * Math.PI) / 180) * PARALLAX;
    const shiftY = Math.sin((center.lat * Math.PI) / 180) * PARALLAX;
    // Aproximar o zoom empurra as estrelas para fora, como se a câmera
    // avançasse no espaço.
    const scale = 1 + Math.max(zoom - 1, 0) * 0.035;
    const rotation = (-bearing * Math.PI) / 180;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';


    for (const star of stars) {
      // O campo é maior que a tela para sobrar margem ao deslocar e girar.
      const fieldX = (star.x - 0.5) * width * 1.8;
      const fieldY = (star.y - 0.5) * height * 1.8;
      const depthFactor = 0.35 + star.depth;

      const twinkle = reduceMotion
        ? 1
        : 0.75 + 0.25 * Math.sin(time / 1400 + star.phase);

      ctx.globalAlpha = star.alpha * twinkle;
      ctx.beginPath();
      ctx.arc(
        fieldX + shiftX * depthFactor,
        fieldY + shiftY * depthFactor,
        star.radius,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.restore();

    drawGlow(ctx, width, height, zoom);
  }

  function loop(time: number): void {
    draw(time);
    frame = requestAnimationFrame(loop);
  }

  resize();

  if (reduceMotion) {
    // Sem animação contínua: redesenha só quando o mapa se move.
    draw(0);
    map.on('move', () => draw(0));
  } else {
    frame = requestAnimationFrame(loop);
  }

  const onResize = (): void => {
    resize();
    draw(performance.now());
  };

  window.addEventListener('resize', onResize);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', onResize);
    canvas.remove();
  };
}
