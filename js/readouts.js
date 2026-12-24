/* Names of the audits and task families, used on every page. A star marks audits that need hospital labels. */
window.READOUTS = {
  attr_plism: { short: "Reference panel", name: "Reference panel (PLISM, 13 stains × 7 scanners)" },
  attr_unseen: { short: "Panel without the pair", name: "Reference panel without the two sources in question" },
  attr_scorpion: { short: "Second panel", name: "Second panel (SCORPION, five other scanners)" },
  attr_local: { short: "Local panel*", name: "Local panel from the two hospitals themselves*" },
  attr_jitter: { short: "Simulated colours", name: "Panel made by simulated colour changes" },
  joint_sae: { short: "Autoencoder, all features", name: "TopK autoencoder on the panel, all features together" },
  attr_sae: { short: "Autoencoder, one by one", name: "TopK autoencoder on the panel, feature by feature" },
  joint_march: { short: "March autoencoder, all features", name: "March autoencoder on the panel, all features together" },
  attr_march: { short: "March autoencoder, one by one", name: "March autoencoder on the panel, feature by feature" },
  fit_classifier: { short: "Scanner classifiers", name: "Output explained by scanner and stain classifiers" },
  flips: { short: "Calls that flip", name: "Calls that change with the scanner on the panel" },
  fit_colour: { short: "Colour regression", name: "Output explained by seven colour measurements" },
  recipe_artefact: { short: "March recipe", name: "March 2026 recipe: artefact features" },
  recipe_balance: { short: "March recipe, ratio", name: "March 2026 recipe: artefact against biology" },
  recipe_colour: { short: "March recipe, all colour", name: "March 2026 recipe: all colour-linked features" },
  known_source: { short: "Source labels known*", name: "Regression on the source itself*" },
};
window.FAMILIES = {
  bench: { short: "Scanner or stain", name: "Scanner or stain, same tissue" },
  oesophagus: { short: "Oesophagus", name: "Hospital, oesophagus tissue" },
  lymph_node: { short: "Lymph node", name: "Hospital, lymph-node tumour" },
  cancer_type: { short: "Cancer type", name: "Hospital, cancer type" },
  mitosis: { short: "New slides", name: "New slides: scanner, breast cancer" },
};
