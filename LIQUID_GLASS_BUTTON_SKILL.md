---
name: liquid-glass-button-system
description: >
  Optical Water-Refraction Liquid Glass Button Design System for modern web apps,
  PWAs, and React/Tailwind/CSS projects. Provides crystal-clear water-droplet
  refraction (SVG dual-axis feDisplacementMap), a zero-stroke live backdrop-reflecting
  meniscus rim (.liquid-glass-rim), and separate calibrated Light/Beige and Dark
  mode optical profiles that work across any button shape (capsule, pill with label,
  icon button, or floating action button).
---

# Liquid Glass Button Design System

Sistem desain tombol **Optical Water-Refraction Liquid Glass** yang membiaskan latar belakang secara real-time saat halaman digulir (*scroll*), tanpa garis stroke kaku, dengan tepi meniskus optik yang dinamis memantulkan warna background di belakangnya secara lebih terang dan kontras seperti pantulan tepi air.

---

## 1. Prinsip Optik Utama (Core Optical Rules)

Agar efek Liquid Glass benar-benar terasa seperti **air / lensa kaca bening** (bukan plastik buram putih atau kotak abu-abu kaku), ikuti 5 aturan wajib berikut:

1. **Zero Static Stroke (`border: none`)**:
   - Jangan pernah memberi `border: 1px solid ...` abu-abu/gelap atau `inset box-shadow` gelap di pinggir tombol. Hal itu memutus ilusi air dan membuat tombol terlihat kaku.
2. **Ultra-Clear Glass Body (Opasitas Rendah)**:
   - Isi latar tombol harus sangat bening (`rgba(255,255,255, 0.02–0.14)` di Light/Beige, `0.008–0.045` di Dark) agar konten yang lewat di belakangnya tidak tertutup kabut susu.
3. **Dual-Axis SVG Convex Refraction (`feDisplacementMap`)**:
   - Gunakan filter SVG global tersembunyi (`#liquid-glass-refract`) dengan dua peta gradien terpisah (sumbu X = kanal Merah, sumbu Y = kanal Hijau) yang digabung lewat `<feBlend mode="screen">` untuk membengkokkan tepi latar belakang layaknya lensa cembung tetesan air.
4. **Live Backdrop-Reflecting Meniscus Rim (`.liquid-glass-rim`)**:
   - Lapisan tepi tipis (`mask-composite: exclude`) memakai `backdrop-filter: saturate(...) contrast(...) brightness(...)` sehingga warna tepi otomatis mengikuti dan menerangkan warna konten yang melintas di belakangnya.
5. **Hindari Penghalang Opak di Belakang Tombol**:
   - Jika tombol diletakkan di dalam sticky `<header>`, jangan pasang background header solid/tebal (mis. 80–95% opak) tepat di belakang tombol. Gunakan **progressive top fade** yang tipis di area tombol agar konten yang di-scroll tetap terlihat jelas untuk dibiaskan oleh kaca.

---

## 2. Profil Optik Terkalibrasi (Light / Beige vs Dark Mode)

| Parameter | Light & Beige Mode | Dark Mode (`.dark` / `.theme-dark`) |
| :--- | :--- | :--- |
| **Backdrop Filter** | `url(#liquid-glass-refract) blur(1.2px) saturate(195%) brightness(1.05)` | `url(#liquid-glass-refract) blur(1.2px) saturate(215%) brightness(1.08)` |
| **Glass Body Fill** | `rgba(255,255,255, 0.08 -> 0.01 -> 0.05)` | `rgba(255,255,255, 0.04 -> 0.006 -> 0.02)` |
| **Inner Caustic Glow (`::before`)** | `padding: 3.5px`, `blur(2px) saturate(275%) contrast(1.22) brightness(1.18)` | `padding: 3px`, `blur(2px) saturate(310%) contrast(1.30) brightness(1.36)` |
| **Meniscus Rim (`.liquid-glass-rim`)** | `padding: 1.2px`, `saturate(360%) contrast(1.48) brightness(1.28)` | `padding: 0.85px`, `saturate(400%) contrast(1.56) brightness(1.78)` |
| **Icon / Text Color** | `#0f172a` (atau `#1c1917` di Beige) | `#ffffff` |
| **Active Press** | `transform: scale(0.93) translateZ(0)` (`180ms`) | `transform: scale(0.93) translateZ(0)` (`180ms`) |

---

## 3. Langkah 1 — Pasang Filter SVG Prosedural Anti-Bocor High-DPI (Sekali per Aplikasi)

> **Penting (Anti-Bocor DPR)**: Jangan gunakan `<feImage>` di dalam `backdrop-filter: url(#...)` karena Chromium/Skia merender `<feImage>` dengan skala CSS pixel (hanya menutupi sudut `1/DPR` pada layar 1.25x–3x). Gunakan **`<feTurbulence>` prosedural 1-octave** + `<feGaussianBlur edgeMode="duplicate">` + `<feDisplacementMap>` agar refraksi pantulan air merata 100% dari atas sampai bawah di semua skala DPI.

```tsx
export const LiquidGlassSvgFilter: React.FC = () => (
  <svg
    aria-hidden="true"
    style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none', overflow: 'hidden' }}
    focusable="false"
  >
    <defs>
      <filter id="liquid-glass-refract" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" edgeMode="duplicate" result="softBg" />
        <feTurbulence type="fractalNoise" baseFrequency="0.014 0.028" numOctaves="1" seed="7" result="lensWave" />
        <feDisplacementMap in="softBg" in2="lensWave" scale="14" xChannelSelector="R" yChannelSelector="G" result="refracted" />
        <feColorMatrix in="refracted" type="saturate" values="1.55" />
      </filter>
    </defs>
  </svg>
);
```

---

## 4. Global CSS Design System (`liquid-glass.css` / `index.css`)

Salin blok CSS ini ke stylesheet global proyek Anda. Efek refraksi pantulan air merata 100% tanpa garis stroke putih kaku, dan tepi tombol otomatis menyala/glow lebih terang mengikuti warna background yang sedang di-scroll.

```css
/* ==========================================================================
   LIQUID GLASS BUTTON SYSTEM — LIGHT & BEIGE MODE (DEFAULT)
   ========================================================================== */
.liquid-glass-btn {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  border: none;
  border-radius: 9999px;
  transform: translateZ(0);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: #0f172a;
  -webkit-backdrop-filter: blur(4px) saturate(210%) contrast(1.06) brightness(1.05);
  backdrop-filter: blur(4px) saturate(210%) contrast(1.06) brightness(1.05);
  backdrop-filter: url(#liquid-glass-refract) blur(1.2px) saturate(195%) brightness(1.05);
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.08) 0%,
    rgba(255, 255, 255, 0.01) 50%,
    rgba(255, 255, 255, 0.05) 100%
  );
  box-shadow:
    0 5px 16px -5px rgba(15, 23, 42, 0.11),
    0 1.5px 4px -1px rgba(15, 23, 42, 0.05),
    inset 0 0.5px 0.6px rgba(255, 255, 255, 0.42),
    inset 0 -0.5px 0.6px rgba(255, 255, 255, 0.18);
  transition:
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 180ms ease,
    background 180ms ease;
}

/* Halo caustic dalam yang memancarkan glow lembut sesuai warna background yang di-scroll */
.liquid-glass-btn::before {
  content: '';
  position: absolute;
  inset: 0.75px;
  border-radius: inherit;
  padding: 3.5px;
  -webkit-backdrop-filter: blur(2px) saturate(275%) contrast(1.22) brightness(1.18);
  backdrop-filter: blur(2px) saturate(275%) contrast(1.22) brightness(1.18);
  background: transparent;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  pointer-events: none;
  z-index: 1;
}

/* Lapisan meniskus super-tipis (zero stroke putih): memantulkan & menerangkan warna latar belakang secara kontras */
.liquid-glass-rim {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.2px;
  -webkit-backdrop-filter: saturate(360%) contrast(1.48) brightness(1.28);
  backdrop-filter: saturate(360%) contrast(1.48) brightness(1.28);
  background: linear-gradient(
    142deg,
    rgba(255, 255, 255, 0.16) 0%,
    rgba(255, 255, 255, 0.01) 34%,
    rgba(255, 255, 255, 0.00) 66%,
    rgba(255, 255, 255, 0.12) 100%
  );
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  pointer-events: none;
  z-index: 2;
}

/* Kilau permukaan air lembut tanpa garis kaku */
.liquid-glass-btn::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background:
    radial-gradient(96% 44% at 26% 0%, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.03) 44%, transparent 68%),
    radial-gradient(74% 38% at 76% 100%, rgba(255, 255, 255, 0.16) 0%, transparent 60%);
  pointer-events: none;
  z-index: 2;
}

.liquid-glass-btn:hover {
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.14) 0%,
    rgba(255, 255, 255, 0.03) 50%,
    rgba(255, 255, 255, 0.09) 100%
  );
  box-shadow:
    0 7px 20px -5px rgba(15, 23, 42, 0.14),
    0 2px 5px -1px rgba(15, 23, 42, 0.06),
    inset 0 0.5px 0.75px rgba(255, 255, 255, 0.55),
    inset 0 -0.5px 0.75px rgba(255, 255, 255, 0.24);
}

.liquid-glass-btn:active {
  transform: scale(0.93) translateZ(0);
}

.liquid-glass-btn:focus-visible {
  outline: 2px solid rgba(59, 130, 246, 0.6);
  outline-offset: 2px;
}

/* ==========================================================================
   LIQUID GLASS BUTTON SYSTEM — DARK MODE (OBSIDIAN HAIRLINE)
   ========================================================================== */
.dark .liquid-glass-btn,
.theme-dark .liquid-glass-btn {
  color: #ffffff;
  -webkit-backdrop-filter: blur(4px) saturate(225%) contrast(1.08) brightness(1.08);
  backdrop-filter: blur(4px) saturate(225%) contrast(1.08) brightness(1.08);
  backdrop-filter: url(#liquid-glass-refract) blur(1.2px) saturate(215%) brightness(1.08);
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.04) 0%,
    rgba(255, 255, 255, 0.006) 50%,
    rgba(255, 255, 255, 0.02) 100%
  );
  box-shadow:
    0 6px 20px -4px rgba(0, 0, 0, 0.56),
    0 1.5px 5px -1px rgba(0, 0, 0, 0.34),
    inset 0 0.5px 0.6px rgba(255, 255, 255, 0.16),
    inset 0 -0.5px 0.6px rgba(255, 255, 255, 0.05);
}

.dark .liquid-glass-btn::before,
.theme-dark .liquid-glass-btn::before {
  padding: 3px;
  -webkit-backdrop-filter: blur(2px) saturate(310%) contrast(1.30) brightness(1.36);
  backdrop-filter: blur(2px) saturate(310%) contrast(1.30) brightness(1.36);
}

.dark .liquid-glass-rim,
.theme-dark .liquid-glass-rim {
  padding: 0.85px;
  -webkit-backdrop-filter: saturate(400%) contrast(1.56) brightness(1.78);
  backdrop-filter: saturate(400%) contrast(1.56) brightness(1.78);
  background: linear-gradient(
    142deg,
    rgba(255, 255, 255, 0.14) 0%,
    rgba(255, 255, 255, 0.01) 34%,
    rgba(255, 255, 255, 0.00) 66%,
    rgba(255, 255, 255, 0.09) 100%
  );
}

.dark .liquid-glass-btn::after,
.theme-dark .liquid-glass-btn::after {
  background:
    radial-gradient(100% 48% at 24% 0%, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0.015) 44%, transparent 68%),
    radial-gradient(75% 40% at 76% 100%, rgba(255, 255, 255, 0.05) 0%, transparent 62%);
}

.dark .liquid-glass-btn:hover,
.theme-dark .liquid-glass-btn:hover {
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.075) 0%,
    rgba(255, 255, 255, 0.018) 52%,
    rgba(255, 255, 255, 0.045) 100%
  );
  box-shadow:
    0 8px 24px -4px rgba(0, 0, 0, 0.62),
    0 2px 6px -1px rgba(0, 0, 0, 0.38),
    inset 0 0.5px 1px rgba(255, 255, 255, 0.30),
    inset 0 -0.5px 0.75px rgba(255, 255, 255, 0.10);
}
```

---

## 5. Langkah 3 — Komponen React Fleksibel (`LiquidGlassButton.tsx`)

Komponen ini bisa dipakai untuk semua variasi tombol di website maupun aplikasi PWA:

- `variant="capsule"` — Kapsul lebar ikon saja (misal tombol `+` di header: `62×34px` / `68×36px`)
- `variant="pill"` — Kapsul dengan ikon + teks (misal `+ Tambah`, `Simpan`, `Filter`)
- `variant="circle"` — Lingkaran ikonik (misal Search, Back, Close, Refresh)
- `variant="fab"` — Floating Action Button melayang di kanan bawah layar

```tsx
import React from 'react';

export type LiquidGlassVariant = 'capsule' | 'pill' | 'circle' | 'fab';
export type LiquidGlassSize = 'sm' | 'md' | 'lg';

interface LiquidGlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LiquidGlassVariant;
  size?: LiquidGlassSize;
  children: React.ReactNode;
}

const SIZE_MAP: Record<LiquidGlassVariant, Record<LiquidGlassSize, string>> = {
  capsule: {
    sm: 'w-[54px] h-[30px]',
    md: 'w-[62px] h-[34px] sm:w-[68px] sm:h-[36px]',
    lg: 'w-[78px] h-[42px]'
  },
  pill: {
    sm: 'h-8 px-3.5 gap-1.5 text-xs font-semibold',
    md: 'h-9 px-4 gap-2 text-xs sm:text-sm font-bold',
    lg: 'h-11 px-6 gap-2.5 text-sm font-bold'
  },
  circle: {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-12 h-12'
  },
  fab: {
    sm: 'w-12 h-12',
    md: 'w-14 h-14',
    lg: 'h-14 px-6 gap-2 text-sm font-bold'
  }
};

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  variant = 'capsule',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  return (
    <button
      type="button"
      className={`liquid-glass-btn ${SIZE_MAP[variant][size]} ${className}`}
      {...props}
    >
      <span aria-hidden="true" className="liquid-glass-rim" />
      <span className="relative z-10 inline-flex items-center justify-center gap-inherit drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
        {children}
      </span>
    </button>
  );
};
```

### Contoh Pemakaian di Proyek Lain

```tsx
// 1. Kapsul ikon '+' di Header (seperti tombol Catat)
<LiquidGlassButton variant="capsule" aria-label="Tambah Data" onClick={handleAdd}>
  <Plus className="w-[19px] h-[19px]" strokeWidth={2.25} />
</LiquidGlassButton>

// 2. Pill dengan teks + ikon (Primary CTA / Filter / Action)
<LiquidGlassButton variant="pill" size="md" onClick={handleSave}>
  <Plus className="w-4 h-4" strokeWidth={2.25} />
  <span>Tambah Posisi</span>
</LiquidGlassButton>

// 3. Tombol melayang di bawah layar (FAB) yang meliquid konten scroll
<div className="fixed bottom-6 right-5 z-40">
  <LiquidGlassButton variant="fab" size="md" aria-label="Buat Baru" onClick={handleCreate}>
    <Plus className="w-6 h-6" strokeWidth={2.25} />
  </LiquidGlassButton>
</div>
```

---

## 6. Bonus — Progressive Top & Bottom Scroll Veil (Agar Efek Liquid Maksimal)

Saat meletakkan `LiquidGlassButton` di dalam sticky header atau floating bottom bar, pasangkan dengan lapisan gradasi & blur progresif tipis ini agar teks halaman perlahan memudar ke tepi layar sambil tetap membiarkan warna dan bentuk melintas di balik tombol kaca:

```css
.progressive-top-blur {
  -webkit-backdrop-filter: blur(8px) saturate(150%);
  backdrop-filter: blur(8px) saturate(150%);
  -webkit-mask-image: linear-gradient(
    to bottom,
    rgba(0, 0, 0, 1) 0%,
    rgba(0, 0, 0, 0.55) 36%,
    rgba(0, 0, 0, 0.14) 68%,
    rgba(0, 0, 0, 0) 100%
  );
  mask-image: linear-gradient(
    to bottom,
    rgba(0, 0, 0, 1) 0%,
    rgba(0, 0, 0, 0.55) 36%,
    rgba(0, 0, 0, 0.14) 68%,
    rgba(0, 0, 0, 0) 100%
  );
}
```

---

## 7. Checklist Verifikasi Implementasi

- [ ] `<LiquidGlassSvgFilter />` terpasang sekali di root DOM (tanpa `display: none`).
- [ ] Setiap tombol selalu menyertakan `<span aria-hidden="true" className="liquid-glass-rim" />` di dalamnya.
- [ ] Konten teks/ikon berada pada `relative z-10` agar selalu tajam di atas lapisan meniskus.
- [ ] Tidak ada `border` solid abu-abu atau background header opak >50% tepat di belakang tombol.
- [ ] Diuji pada tema **Light**, **Beige/Warm**, dan **Dark Mode** saat menggulir di atas teks, grafik berwarna, dan gambar.
