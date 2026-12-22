// ISO 3166 alpha-2/alpha-3 pairs. FIDE also uses federation-specific codes.
const iso =
  "ADAND AEARE AFAFG AGATG AIAIA ALALB AMARM AOAGO AQATA ARARG ASASM ATAUT AUAUS AWABW AXALA AZAZE BABIH BBBRB BDBGD BEBEL BFBFA BGBGR BHBHR BIBDI BJBEN BLBLM BMBMU BNBRN BOBOL BQBES BRBRA BSBHS BTBTN BVBVT BWBWA BYBLR BZBLZ CACAN CCCCK CDCOD CFCAF CGCOG CHCHE CICIV CKCOK CLCHL CMCMR CNCHN COCOL CRCRI CUCUB CVCPV CWCUW CXCXR CYCYP CZCZE DEDEU DJDJI DKDNK DMDMA DODOM DZDZA ECECU EEEST EGEGY EHESH ERERI ESESP ETETH FIFIN FJFJI FKFLK FMFSM FOFRO FRFRA GAGAB GBGBR GDGRD GEGEO GFGUF GGGGY GHGHA GIGIB GLGRL GMGMB GNGIN GPGLP GQGNQ GRGRC GSSGS GTGTM GUGUM GWGNB GYGUY HKHKG HMHMD HNHND HRHRV HTHTI HUHUN IDIDN IEIRL ILISR IMIMN ININD IOIOT IQIRQ IRIRN ISISL ITITA JEJEY JMJAM JOJOR JPJPN KEKEN KGKGZ KHKHM KIKIR KMCOM KNKNA KPPRK KRKOR KWKWT KYCYM KZKAZ LALAO LBLBN LCLCA LILIE LKLKA LRLBR LSLSO LTLTU LULUX LVLVA LYLBY MAMAR MCMCO MDMDA MEMNE MFMAF MGMDG MHMHL MKMKD MLMLI MMMMR MNMNG MOMAC MPMNP MQMTQ MRMRT MSMSR MTMLT MUMUS MVMDV MWMWI MXMEX MYMYS MZMOZ NANAM NCNCL NENER NFNFK NGNGA NINIC NLNLD NONOR NPNPL NRNRU NUNIU NZNZL OMOMN PAPAN PEPER PFPYF PGPNG PHPHL PKPAK PLPOL PMSPM PNPCN PRPRI PSPSE PTPRT PWPLW PYPRY QAQAT REREU ROROU RSSRB RURUS RWRWA SASAU SBSLB SCSYC SDSDN SESWE SGSGP SHSHN SISVN SJSJM SKSVK SLSLE SMSMR SNSEN SOSOM SRSUR SSSSD STSTP SVSLV SXSXM SYSYR SZSWZ TCTCA TDTCD TFATF TGTGO THTHA TJTJK TKTKL TLTLS TMTKM TNTUN TOTON TRTUR TTTTO TVTUV TWTWN TZTZA UAUKR UGUGA UMUMI USUSA UYURY UZUZB VAVAT VCVCT VEVEN VGVGB VIVIR VNVNM VUVUT WFWLF WSWSM YEYEM YTMYT ZAZAF ZMZMB ZWZWE".split(
    " ",
  );
const federations: Record<string, string> = {
  ENG: "GB",
  SCO: "GB",
  WLS: "GB",
  WAL: "GB",
  NIR: "GB",
  GER: "DE",
  SUI: "CH",
  NED: "NL",
  DEN: "DK",
  POR: "PT",
  GRE: "GR",
  BUL: "BG",
  LAT: "LV",
  SLO: "SI",
  CRO: "HR",
  ARM: "AM",
  EST: "EE",
  KOS: "XK",
  ALG: "DZ",
  ANG: "AO",
  BAN: "BD",
  BER: "BM",
  BOT: "BW",
  BRN: "BH",
  BRU: "BN",
  BUR: "BF",
  CAM: "KH",
  CAY: "KY",
  CGO: "CG",
  CHA: "TD",
  CHI: "CL",
  CRC: "CR",
  ESA: "SV",
  FIJ: "FJ",
  GAM: "GM",
  GEQ: "GQ",
  GUA: "GT",
  GUI: "GN",
  HAI: "HT",
  HON: "HN",
  INA: "ID",
  IRI: "IR",
  KSA: "SA",
  KUW: "KW",
  LIB: "LB",
  MAD: "MG",
  MAS: "MY",
  MAW: "MW",
  MGL: "MN",
  MON: "MC",
  MRI: "MU",
  MTN: "MR",
  NGR: "NG",
  NEP: "NP",
  NIG: "NE",
  OMA: "OM",
  PAR: "PY",
  PHI: "PH",
  PLE: "PS",
  PUR: "PR",
  RSA: "ZA",
  SIN: "SG",
  SRI: "LK",
  SUD: "SD",
  TAN: "TZ",
  TOG: "TG",
  TPE: "TW",
  UAE: "AE",
  URU: "UY",
  VIE: "VN",
  ZAM: "ZM",
  ZIM: "ZW",
};
const labels = new Intl.DisplayNames(["en"], { type: "region" });
export const countries = [...iso.map((pair) => pair.slice(0, 2)), "XK"]
  .map((code) => ({ code, name: labels.of(code) || code }))
  .sort((a, b) => a.name.localeCompare(b.name));
export function countryCode(value?: string) {
  const code = value?.split("/").pop()?.toUpperCase();
  if (!code) return;
  if (code.length === 2) return code;
  return federations[code] || iso.find((pair) => pair.slice(2) === code)?.slice(0, 2);
}
export type Ratings = Partial<Record<"standard" | "rapid" | "blitz" | "bullet" | "daily", number>>;
export type Filters = { countries: string[]; min: string; max: string };
export function matchesFilter(filters: Filters, country?: string, ratings?: Ratings) {
  if (filters.countries.length && !filters.countries.includes(countryCode(country) || "")) return false;
  if (!filters.min && !filters.max) return true;
  return Object.values(ratings || {}).some(
    (r) =>
      typeof r === "number" && r > 0 && r >= Number(filters.min || 0) && r <= Number(filters.max || Infinity),
  );
}
