// Editorial crosswalk. Original pathway IDs, terms and evidence remain intact.
// A pathway can appear under multiple service lines, once per result set.
const additionalLines = {
  "tt-neuro": ["Neurosciences"],
  "ky-brain": ["Oncology"],
  "qa-gene": ["Neurosciences"],
  "py-sma": ["Neurosciences"],
  "sa-hemoglobin": ["Hematology"],
  "tt-blood": ["Hematology"],
  "pa-ortho": ["Orthopedics"],
  "tt-heart": ["Cardiac"],
  "gt-heart": ["Cardiac"],
  "uy-cardio": ["Cardiac"],
  "uy-chylo": ["Cardiac"],
  "ae-cardiac": ["Cardiac", "Transplant"],
  "uy-combined": ["Cardiac"],
  "ec-retina": ["Oncology"],
  "uy-retina": ["Oncology"],
  "tt-cancer": ["Oncology"],
  "kw-autologous": ["Oncology", "Transplant"],
  "sv-marrow": ["Transplant"],
  "do-liver": ["Transplant"],
  "ae-chn-cell": ["Oncology"],
  "ae-dubai-choices": ["Oncology"],
  "pa-burn": ["Burn care"],
  "mx-burn": ["Burn care"],
  "mx-chiapas-burn": ["Burn care"],
};
export function linesFor(p) {
  const group =
    {
      "Proton therapy": "Oncology",
      "Radiation oncology": "Oncology",
      Neurosurgery: "Neurosciences",
      "Cardiopulmonary care": "Cardiac",
    }[p.service] || p.service;
  return [
    ...new Set([
      group,
      ...(additionalLines[p.id] || []),
      ...(/\bCAR[ -]?T\b/i.test(p.indication) ? ["Oncology"] : []),
    ]),
  ];
}
export const contextOnly = (p) =>
  [
    "Signed agreement",
    "Program ended",
    "Domestic benefit",
    "Local care only",
    "Individual ruling",
    "Conflicting guidance",
  ].includes(p.basis);
export function destination(p) {
  if (contextOnly(p)) return p.basis;
  if (/^Named /.test(p.channel)) return "Institution named";
  if (p.channel === "Center unassigned") return "Institution not specified";
  if (p.channel === "U.S. route unconfirmed") return "U.S. route unconfirmed";
  return p.channel;
}
// A discussion is anchored to an existing local pathway. Clinical references
// support the comparator only. Neither a referral nor a benefit is inferred.
export const discussions = {
  "on-proton": {
    line: "Oncology",
    title: "Proton therapy and Ontario’s preferred providers",
    local: ["ca-ohip", "ca-proton"],
    finding:
      "Ontario’s Ministry of Health lists six U.S. proton providers for residents with prior approval, including two pediatric-only providers and one adult-only provider. The list does not establish a local capacity gap for a particular patient.",
    reference: "Mayo Clinic · International cancer care",
    url: "https://www.mayoclinic.org/international/specialties/cancer-care",
    comparator:
      "Mayo describes proton therapy as a treatment option. It is not among the six providers on this Ontario list. A service listing cannot establish coverage or self-pay demand.",
    question:
      "Has the team confirmed the applicable provincial arrangement and checked local options before requesting a private estimate?",
  },
  "sa-hemoglobin": {
    line: "Hematology",
    title: "Casgevy for children aged 2–11",
    local: ["dl11", "dl12"],
    finding:
      "The Saudi regulator lists ages 12 and up for recurrent sickle cell crises or transfusion-dependent beta thalassemia. King Faisal reported gene therapy for sickle cell disease in April 2026 without establishing this product or age group.",
    reference: "FDA approval letter · Jul 1, 2026",
    url: "https://www.fda.gov/media/193444/download?attachment=",
    comparator:
      "The FDA extended the U.S. indication to ages 2–11 for sickle cell disease with recurrent vaso-occlusive crises or transfusion-dependent thalassemia.",
    question:
      "Can local centers accept younger children under another route? Confirm product, age, capacity and follow-up before discussing a U.S. evaluation.",
  },
  "bc-cart-l2": {
    line: "Oncology",
    title: "Second-line CAR T for large B-cell lymphoma",
    local: ["cp5", "cae3", "cae5"],
    finding:
      "BC Cancer began local CAR T treatment in March 2024. Its second-line pathway has specific criteria and a separate capacity exception for U.S. review.",
    reference: "FDA · Yescarta indication",
    url: "https://www.fda.gov/vaccines-blood-biologics/cellular-gene-therapy-products/yescarta",
    comparator:
      "The U.S. label includes adults with large B-cell lymphoma refractory to first-line chemoimmunotherapy or relapsing within 12 months of it.",
    question:
      "Can the referring team document the treatment window and current provincial capacity? Check product-specific intake and financial clearance separately.",
  },
  "bb-valve": {
    line: "Cardiac",
    title: "Reoperation after transcatheter aortic valve replacement",
    local: ["src-f5ab527929"],
    finding:
      "Queen Elizabeth Hospital reported local transcatheter aortic valve implantation on Jan 29, 2026. That report does not establish local explant capacity.",
    reference: "Cleveland Clinic · Surgical case series",
    url: "https://consultqd.clevelandclinic.org/tavr-explantation-guidance-for-managing-a-growing-clinical-need",
    comparator:
      "Cleveland Clinic describes complex valve removal after previous transcatheter treatment. Its surgical series does not compare outcomes with Barbados.",
    question:
      "Which redo cases can the local team manage, and when would it seek a multidisciplinary valve review?",
  },
  "ky-brain": {
    line: "Neurosciences",
    title: "Awake brain tumor surgery and functional mapping",
    local: ["src-f44b449727"],
    finding:
      "The Health Services Authority reported an awake resection with speech monitoring in October 2024. One case does not establish routine availability.",
    reference: "Mayo Clinic · Procedure overview",
    url: "https://www.mayoclinic.org/tests-procedures/awake-brain-surgery/about/pac-20384913?p=1",
    comparator:
      "Mayo describes mapping speech, movement and other functions before or during surgery. The procedure itself is already documented locally.",
    question:
      "Which mapping techniques are available for this case, and would a remote review of imaging resolve the question before anyone travels?",
  },
  "pa-ortho": {
    line: "Orthopedics",
    title: "Pediatric limb reconstruction and rehabilitation",
    local: ["pa-clinic"],
    finding:
      "Shriners and The Panama Clinic signed for quarterly orthopedic and burn outreach on Aug 12, 2026. The agreement does not confirm local limb reconstruction or completed clinics.",
    reference: "Shriners Children’s · Surgical rehabilitation",
    url: "https://www.shrinerschildrens.org/en/pediatric-care/physical-therapy-with-an-external-fixator",
    comparator:
      "Shriners describes limb lengthening with external fixation or internal devices, paired with individualized rehabilitation.",
    question:
      "Can the outreach team confirm local surgical options and identify who would supervise rehabilitation after a return home?",
  },
};
export const isDiscussion = (s) => s.page === "care" && s.filter === "self-pay";
export const discussionLines = (x) =>
  x.line === "Orthopedics" ? [x.line, "Rehabilitation"] : [x.line];
