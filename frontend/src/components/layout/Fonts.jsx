'use client';   // so that the build puts the font files in the site (files imported by server-only code are left out)
import archivo from '../../assets/fonts/archivo.woff2';
import archivoRupee from '../../assets/fonts/archivo-rupee.woff2';
import archivoExt from '../../assets/fonts/archivo-ext.woff2';
import archivoItalic from '../../assets/fonts/archivo-italic.woff2';
import caveat from '../../assets/fonts/caveat.woff2';

// Archivo (weights 400-900, widths 62-100%) and Caveat (500-600), served from our own site: a phone does not have to
// reach Google's servers before it can draw text. The files come from scripts/make-fonts.py; a weight or width outside
// these ranges needs new files. The browser fetches only the files whose characters are on the page.
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const RUPEE = 'U+20B9';   // on nearly every page, so it has a small file of its own instead of the whole EXT file
const EXT = 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20B8,U+20BA-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF';

const face = (family, src, range, { style = 'normal', weight = '400 900', stretch = 'font-stretch:62% 100%;' } = {}) =>
  `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};${stretch}font-display:swap;src:url("${src}") format("woff2");unicode-range:${range}}`;

const FACES = [
  face('Archivo', archivo, LATIN),
  face('Archivo', archivoRupee, RUPEE),
  face('Archivo', archivoExt, EXT),
  face('Archivo', archivoItalic, LATIN, { style: 'italic' }),
  face('Caveat', caveat, LATIN, { weight: '500 600', stretch: '' })
].join('');

export default function Fonts() {
  return (
    <>
      <link rel="preload" as="font" type="font/woff2" href={archivo} crossOrigin="anonymous" />
      <style dangerouslySetInnerHTML={{ __html: FACES }} />
    </>
  );
}
