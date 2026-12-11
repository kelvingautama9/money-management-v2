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
| **Backdrop Blur** | `blur(1.5px) saturate(195%) brightness(1.03)` | `blur(1.5px) saturate(210%) brightness(1.06)` |
| **Glass Body Fill** | `rgba(255,255,255, 0.14 -> 0.02 -> 0.09)` | `rgba(255,255,255, 0.045 -> 0.008 -> 0.025)` |
| **Meniscus Rim Width** | `padding: 2px` | `padding: 0.85px` (hairline obsidian) |
| **Meniscus Rim Boost** | `saturate(280%) contrast(134%) brightness(1.20)` | `saturate(320%) contrast(142%) brightness(1.55)` |
| **Icon / Text Color** | `#0f172a` (atau `#1c1917` di Beige) | `#ffffff` |
| **Active Press** | `transform: scale(0.93)` (`180ms`) | `transform: scale(0.93)` (`180ms`) |

---

## 3. Langkah 1 — Pasang Filter SVG Optik Global (Sekali per Aplikasi)

Pasang elemen `<svg>` tersembunyi ini sekali di root layout (misalnya di `App.tsx`, `Layout.tsx`, atau `index.html`).

> **Penting**: Jangan gunakan `display: none` karena Chromium akan menonaktifkan referensi `<filter>`. Gunakan `position: fixed; width: 0; height: 0; pointer-events: none; overflow: hidden;`.

```tsx
export const LiquidGlassSvgFilter: React.FC = () => {
  const redAxisMapUri =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 60'%3E%3Cdefs%3E%3ClinearGradient id='r' x1='0%25' y1='0%25' x2='100%25' y2='0%25'%3E%3Cstop offset='0%25' stop-color='%23ff0000'/%3E%3Cstop offset='20%25' stop-color='%23800000'/%3E%3Cstop offset='80%25' stop-color='%23800000'/%3E%3Cstop offset='100%25' stop-color='%23000000'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='120' height='60' fill='url(%23r)'/%3E%3C/svg%3E";

  const greenAxisMapUri =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 60'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0%25' y1='0%25' x2='0%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%2300ff00'/%3E%3Cstop offset='30%25' stop-color='%23008000'/%3E%3Cstop offset='70%25' stop-color='%23008000'/%3E%3Cstop offset='100%25' stop-color='%23000000'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='120' height='60' fill='url(%23g)'/%3E%3C/svg%3E";

  return (
    <svg
      aria-hidden="true"
      style={{
        position: 'fixed',
        width: 0,
        height: 0,
        pointerEvents: 'none',
        overflow: 'hidden'
      }}
      focusable="false"
    >
      <defs>
        <filter
          id="liquid-glass-refract"
          x="-15%"
          y="-15%"
          width="130%"
          height="130%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={redAxisMapUri}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="mapR"
          />
          <feImage
            href={greenAxisMapUri}
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="mapG"
          />
          <feBlend in="mapR" in2="mapG" mode="screen" result="dispMap" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.1" result="softBg" />
          <feDisplacementMap
            in="softBg"
            in2="dispMap"
            scale="24"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          <feColorMatrix in="refracted" type="saturate" values="1.75" />
        </filter>
      </defs>
    </svg>
  );
};
```

---

## 4. Langkah 2 — Global CSS Design System (`liquid-glass.css` / `index.css`)

Salin blok CSS ini ke stylesheet global proyek Anda. Sistem ini otomatis mendukung **fallback mulus** untuk Safari/Firefox (tetap mendapatkan blur + saturasi + meniskus optik) dan **refraksi penuh** pada Chromium/Chrome Android/Desktop.

```css
/* ==========================================================================
   LIQUID GLASS BUTTON SYSTEM — LIGHT & BEIGE MODE (DEFAULT)
   ========================================================================== */
.liquid-glass-btn {
  position: relative;
  overflow: hidden;
  border: none;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: #0f172a;
  /* Fallback untuk browser non-Chromium */
  -webkit-backdrop-filter: blur(4px) saturate(200%) brightness(1.03);
  backdrop-filter: blur(4px) saturate(200%) brightness(1.03);
  /* Refraksi optik tetesan air real-time untuk Chromium */
  backdrop-filter: url(#liquid-glass-refract) blur(1.5px) saturate(195%) brightness(1.03);
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.14) 0%,
    rgba(255, 255, 255, 0.02) 52%,
    rgba(255, 255, 255, 0.09) 100%
  );
  box-shadow:
    0 5px 16px -5px rgba(15, 23, 42, 0.11),
    0 1.5px 4px -1px rgba(15, 23, 42, 0.05),
    inset 0 0.75px 0.75px rgba(255, 255, 255, 0.88),
    inset 0 -0.75px 1px rgba(255, 255, 255, 0.42);
  transition:
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 180ms ease,
    background 180ms ease;
}

/* Lapisan meniskus tipis: memantulkan & menerangkan warna latar belakang secara live */
.liquid-glass-rim {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 2px;
  -webkit-backdrop-filter: saturate(280%) contrast(134%) brightness(1.20);
  backdrop-filter: saturate(280%) contrast(134%) brightness(1.20);
  background: linear-gradient(
    142deg,
    rgba(255, 255, 255, 0.78) 0%,
    rgba(255, 255, 255, 0.08) 38%,
    rgba(255, 255, 255, 0.04) 64%,
    rgba(255, 255, 255, 0.65) 100%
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
    radial-gradient(105% 52% at 26% 0%, rgba(255, 255, 255, 0.46) 0%, rgba(255, 255, 255, 0.06) 44%, transparent 70%),
    radial-gradient(80% 44% at 76% 100%, rgba(255, 255, 255, 0.28) 0%, transparent 62%);
  pointer-events: none;
  z-index: 2;
}

.liquid-glass-btn:hover {
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.20) 0%,
    rgba(255, 255, 255, 0.04) 52%,
    rgba(255, 255, 255, 0.13) 100%
  );
  box-shadow:
    0 7px 20px -5px rgba(15, 23, 42, 0.14),
    0 2px 5px -1px rgba(15, 23, 42, 0.06),
    inset 0 0.75px 1px rgba(255, 255, 255, 0.96),
    inset 0 -0.75px 1px rgba(255, 255, 255, 0.50);
}

.liquid-glass-btn:active {
  transform: scale(0.93);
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
  -webkit-backdrop-filter: blur(4px) saturate(215%) brightness(1.06);
  backdrop-filter: blur(4px) saturate(215%) brightness(1.06);
  backdrop-filter: url(#liquid-glass-refract) blur(1.5px) saturate(210%) brightness(1.06);
  background: linear-gradient(
    168deg,
    rgba(255, 255, 255, 0.045) 0%,
    rgba(255, 255, 255, 0.008) 52%,
    rgba(255, 255, 255, 0.025) 100%
  );
  box-shadow:
    0 6px 20px -4px rgba(0, 0, 0, 0.56),
    0 1.5px 5px -1px rgba(0, 0, 0, 0.34),
    inset 0 0.5px 0.75px rgba(255, 255, 255, 0.22),
    inset 0 -0.5px 0.75px rgba(255, 255, 255, 0.07);
}

.dark .liquid-glass-rim,
.theme-dark .liquid-glass-rim {
  padding: 0.85px;
  -webkit-backdrop-filter: saturate(320%) contrast(142%) brightness(1.55);
  backdrop-filter: saturate(320%) contrast(142%) brightness(1.55);
  background: linear-gradient(
    142deg,
    rgba(255, 255, 255, 0.28) 0%,
    rgba(255, 255, 255, 0.03) 34%,
    rgba(255, 255, 255, 0.015) 66%,
    rgba(255, 255, 255, 0.18) 100%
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
