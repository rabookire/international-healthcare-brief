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
// A general authorization rule cannot establish a service-specific funded route.
// The PRUWell benefit covers a remote consultation, not travel for treatment.
export const contextOnly = (p) =>
  p.id === "id-virtual" ||
  [
    "General rule",
    "Signed agreement",
    "Program ended",
    "Domestic benefit",
    "Local care only",
    "Individual ruling",
    "Conflicting guidance",
  ].includes(p.basis);
export function destination(p) {
  if (p.id === "id-virtual") return "Remote consultation";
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
      "Princess Margaret offers a proton plan comparison in Ontario. OHIP lists six U.S. proton providers for residents with prior approval. Two accept children only and one accepts adults only. Where a preferred provider arrangement applies, OHIP pays nothing for equivalent care abroad at a provider outside the arrangement.",
    reference: "Mayo Clinic · International cancer care",
    url: "https://www.mayoclinic.org/international/specialties/cancer-care",
    comparator:
      "Mayo lists proton therapy as a treatment option. It is absent from Ontario’s six-provider list.",
    question:
      "Has the referring team reviewed the local plan comparison and confirmed the applicable provider arrangement?",
  },
  "sa-hemoglobin": {
    line: "Hematology",
    title: "Casgevy for children aged 2–11",
    local: ["dl11", "dl12"],
    finding:
      "Saudi Arabia’s regulator lists Casgevy from age 12 for sickle cell disease with recurrent vaso-occlusive crises or transfusion-dependent beta thalassemia. King Faisal reported a gene therapy trial case in April 2026. Its report does not establish Casgevy access for younger children.",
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
      "BC began local CAR T treatment in March 2024. Its second-line criteria include transplant eligibility and fitness. The referral form allows exploration of overseas options when BC lacks capacity and the wait elsewhere in Canada is clinically unacceptable.",
    reference: "FDA · Yescarta indication",
    url: "https://www.fda.gov/vaccines-blood-biologics/cellular-gene-therapy-products/yescarta",
    comparator:
      "The U.S. Yescarta indication includes adults with large B-cell lymphoma refractory to first-line chemoimmunotherapy or relapsing within 12 months of it.",
    question:
      "Can the referring team document the treatment window and current provincial capacity? Check product-specific intake and financial clearance separately.",
  },
  "bb-valve": {
    line: "Cardiac",
    title: "Reoperation after transcatheter aortic valve replacement",
    local: ["src-f5ab527929"],
    finding:
      "Queen Elizabeth Hospital reported local transcatheter aortic valve implantation on Jan 29, 2026. That report does not establish local explant capacity.",
    reference: "Cleveland Clinic · Expert review, Jun 24, 2024",
    url: "https://consultqd.clevelandclinic.org/tavr-explantation-guidance-for-managing-a-growing-clinical-need",
    comparator:
      "Cleveland Clinic describes the surgical challenges of removing a failed transcatheter valve. The review provides no comparison of outcomes with Barbados.",
    question:
      "Which redo cases can the local team manage, and when would it seek a multidisciplinary valve review?",
  },
  "ky-brain": {
    line: "Neurosciences",
    title: "Awake brain tumor surgery and functional mapping",
    local: ["src-f44b449727"],
    finding:
      "In October 2024 the Cayman Islands Health Services Authority described one awake brain tumor resection with speech monitoring. One case does not establish routine availability.",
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
      "On Aug 12, 2026, Shriners and The Panama Clinic signed an agreement for four pediatric orthopedic and burn outreach clinics per year. The announcement does not confirm completed visits or local limb reconstruction.",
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
