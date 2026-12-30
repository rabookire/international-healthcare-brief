// Dec 29 citation review. Exact URLs only. These are reader alternatives,
// never event dates, coverage evidence, or replacements in canonical exports.
// Remove a flag after confirming the original article or document works again.
const reviewed = new Map([
  // An HTTP 200 from the ministry displayed an access notice in Chrome.
  [
    "https://www.gov.kz/org/maidd/press/news/details/1351197?lang=en",
    {
      href: "https://qazinform.com/news/kazakhstan-and-cleveland-clinic-partner-on-digital-healthcare-and-ai-11794b",
      label: "Qazinform · Dec 17, 2026",
      source: "kz-umc-cleveland",
    },
  ],
  [
    "https://www.clevelandclinicabudhabi.ae/en/media-center/news/over-3000-robotic-surgeries-completed-at-ccad",
    {
      href: "https://www.wam.ae/en/article/c3vp09z-over-3000-robotic-surgeries-completed-cleveland",
      label: "Emirates News Agency · Dec 22, 2026",
      source: "ihb-0003-ref-2",
    },
  ],
  [
    "https://www.clevelandclinicabudhabi.ae/en/media-center/news/ccad-announces-first-telestroke-partnership",
    {
      href: "https://www.wam.ae/en/article/c3qxjd1-cleveland-clinic-abu-dhabi-nmc-royal-hospital",
      label: "Emirates News Agency · Dec 14, 2026",
      source: "ae-ccad-nmc",
    },
  ],
  [
    "https://www.clevelandclinicabudhabi.ae/en/media-center/news/ccad-collaborates-with-cleveland-clinic-in-the-us",
    {
      href: "https://www.mediaoffice.abudhabi/en/health/cleveland-clinic-abu-dhabi-performs-worlds-first-robotic-assisted-transcontinental-ultrasound-focal-therapy-procedure-for-prostate-cancer/",
      label: "Abu Dhabi Media Office · Apr 16, 2025",
      source: "ag7",
    },
  ],
  [
    "https://www.clevelandclinicabudhabi.ae/en/media-center/news/ccad-to-partner-with-kuwait-based-dawi-for-advanced-regional-healthcare-delivery",
    {
      href: "https://www.wam.ae/en/article/by8o7ke-cleveland-clinic-abu-dhabi-partners-with",
      label: "Emirates News Agency · Jan 15, 2026",
    },
  ],
  [
    "https://www.clevelandclinicabudhabi.ae/en/about-us/who-we-are",
    {
      href: "https://my.clevelandclinic.org/locations/directions/279-cleveland-clinic-abu-dhabi",
      label: "Cleveland Clinic · Location listing",
    },
  ],
  [
    "https://www.fnr.gub.uy/tromboendarterectomia-pulmonar-en-el-exterior/",
    {
      href: "https://www.fnr.gub.uy/info-tromboendarterectomia-pulmonar/",
      label: "FNR · Current procedure guidance",
      source: "src-c75e643707",
    },
  ],
  [
    "https://www.igssgt.org/wp-content/uploads/2025/07/Compendio-de-Leyes-en-materia-de-Seguridad-Social-IGSS.pdf#page=163",
    {
      href: "https://www.igssgt.org/wp-content/uploads/2026/09/Acuerdo-Gubernativo-No-215-2023-y-Acuerdo-No-1543-de-Junta-Directiva-del-IGSS.pdf#page=3",
      label: "IGSS · Agreement 1543, article 6",
      source: "gt8",
    },
  ],
  [
    "https://www.transparencia.gob.sv/institutions/isss/documents/576399/download#page=16",
    {
      href: "https://transparencia.gob.sv/descarga_archivo.php?id=NTc2Mzk5#page=16",
      label: "ISSS · 2024 work plan, PDF page 16",
      source: "sv2",
    },
  ],
  [
    "https://www.adres.gov.co/analitica/Documents/Efecto_PVS_salud_2018-2023.pdf#page=7",
    {
      href: "https://www.adres.gov.co/api/media/file/Efecto_PVS_salud_2018-2023.pdf#page=7",
      label: "ADRES · 2018–23 study, PDF page 7",
      source: "mc15",
    },
  ],
  [
    "https://age.chiapas.gob.mx/Content/docs/otros/6to%20Informe%20de%20Gobierno%202024.pdf#page=76",
    {
      source: "mc5",
    },
  ],
  [
    "https://www.unibe.edu.do/wp-content/uploads/2025/12/Boletin-septiembre-diciembre-2025.pdf#page=20",
    {},
  ],
]);
export const accessFor = (url) => reviewed.get(url);
