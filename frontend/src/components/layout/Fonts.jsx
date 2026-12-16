// Google Fonts, as each old page loaded them: Archivo (with width) and Caveat.
const FAMILIES = {
  home: 'family=Archivo:wdth,wght@62..125,100..900&family=Caveat:wght@500;600',
  site: 'family=Archivo:ital,wdth,wght@0,62..125,400..900;1,62..125,400..900&family=Caveat:wght@600',
  admin: 'family=Archivo:wdth,wght@62..125,400..800&family=Caveat:wght@600'
};

export default function Fonts({ set = 'site' }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${FAMILIES[set]}&display=swap`} />
    </>
  );
}
