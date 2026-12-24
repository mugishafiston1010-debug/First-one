/**
 * Free readiness check. Pure logic: runs in the browser, and again on the server when a plan is saved.
 * It measures how ready the PAPERWORK is. It never predicts admission or a scholarship.
 */
export type Option = { value: string; label: string };
export type Question = { id: QuestionId; title: string; hint?: string; options: Option[] };
export type QuestionId = "level" | "certificate" | "passport" | "translation" | "medical" | "field" | "letter" | "russian" | "money";
export type Answers = Record<QuestionId, string>;

export const QUESTIONS: Question[] = [
  { id: "level", title: "What do you want to study in Russia?", options: [
    { value: "bachelor", label: "Bachelor's or specialist degree" },
    { value: "master", label: "Master's degree" },
    { value: "phd", label: "PhD" },
    { value: "language", label: "Russian language year only" },
  ] },
  { id: "certificate", title: "Do you have your last certificate and transcript?", hint: "Secondary school for a bachelor's, bachelor's degree for a master's.", options: [
    { value: "yes", label: "Yes, both" },
    { value: "partly", label: "Only one of them" },
    { value: "soon", label: "Not yet, I finish this school year" },
  ] },
  { id: "passport", title: "Do you have a passport?", options: [
    { value: "long", label: "Yes, valid for 2 years or more" },
    { value: "short", label: "Yes, but it expires sooner" },
    { value: "no", label: "No" },
  ] },
  { id: "translation", title: "Are your documents translated into Russian and notarised?", options: [
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
    { value: "unsure", label: "I don't know what is needed" },
  ] },
  { id: "medical", title: "Do you have a recent medical certificate?", hint: "Universities normally ask for one, often with an HIV test.", options: [
    { value: "yes", label: "Yes, less than 6 months old" },
    { value: "no", label: "No, or it is older" },
  ] },
  { id: "field", title: "Have you chosen your field and universities?", options: [
    { value: "both", label: "Yes, field and universities" },
    { value: "field", label: "Only the field" },
    { value: "none", label: "Not yet" },
  ] },
  { id: "letter", title: "Have you written your motivation letter?", options: [
    { value: "yes", label: "Yes, and someone checked it" },
    { value: "draft", label: "I have a draft" },
    { value: "no", label: "No" },
  ] },
  { id: "russian", title: "How is your Russian?", options: [
    { value: "good", label: "I can study in Russian" },
    { value: "basic", label: "Basic" },
    { value: "none", label: "I don't speak it" },
  ] },
  { id: "money", title: "How will you pay for your studies?", options: [
    { value: "scholarship", label: "Only with a scholarship" },
    { value: "either", label: "Scholarship first, but my family can pay" },
    { value: "self", label: "My family or sponsor pays" },
  ] },
];

/** Points for paperwork questions. "level", "russian" and "money" choose the route, not the score. */
const POINTS: Partial<Record<QuestionId, Record<string, number>>> = {
  certificate: { yes: 25, partly: 12, soon: 8 },
  passport: { long: 25, short: 12, no: 0 },
  translation: { yes: 15, no: 0, unsure: 0 },
  medical: { yes: 10, no: 0 },
  field: { both: 15, field: 7, none: 0 },
  letter: { yes: 10, draft: 5, no: 0 },
};

export type Step = { title: string; detail: string; urgent?: boolean };
export type Route = "scholarship" | "both" | "contract";
export type Result = { score: number; route: Route; routeTitle: string; routeText: string; steps: Step[]; selfReady: boolean };

export function isComplete(a: Partial<Answers>): a is Answers {
  return QUESTIONS.every((q) => q.options.some((o) => o.value === a[q.id]));
}

export function evaluate(a: Answers): Result {
  const score = Object.entries(POINTS).reduce((s, [id, pts]) => s + (pts![a[id as QuestionId]] ?? 0), 0);
  const steps: Step[] = [];
  const add = (title: string, detail: string, urgent = false) => steps.push({ title, detail, urgent });

  if (a.passport === "no") add("Apply for your passport this week", "Nothing else can be finished without it: your name on every translation must match your passport.", true);
  if (a.passport === "short") add("Renew your passport", "A study visa needs a passport with long validity. Renew it before you translate your documents.", true);
  if (a.certificate === "partly") add("Get the missing certificate or transcript", "Ask your school for an official, stamped copy.", true);
  if (a.certificate === "soon") add("Ask your school for an interim transcript", "It shows your marks so far. You add the final certificate after graduation.");
  if (a.translation !== "yes") add("Translate your documents into Russian", "The translation must be certified. Ask the university which form it accepts before you pay a translator.");
  if (a.medical === "no") add("Plan your medical certificate", "Do it close to the application, because it is only valid for a limited time.");
  if (a.field === "none") add("Choose your field", "Pick the field first, then compare universities and cities.");
  if (a.field !== "both") add("Make a list of universities", "Mix strong and realistic choices, and confirm that each programme accepts international students this year.");
  if (a.letter === "no") add("Write your motivation letter", "One page, in your own words: what you want to study, why, and what you will do with it.");
  if (a.letter === "draft") add("Have your motivation letter checked", "Ask a teacher or someone who has already been admitted.");
  if (a.russian !== "good") add(a.russian === "none" ? "Start the Russian alphabet now" : "Keep practising Russian", "Many programmes begin with a preparatory year of Russian. Ten minutes a day before you travel helps a lot.");

  const route: Route = a.money === "scholarship" ? "scholarship" : a.money === "self" ? "contract" : "both";
  const text: Record<Route, [string, string]> = {
    scholarship: ["Government scholarship", "Your route is the state-funded place. Applying is free and you do it in your own name. Many people compete for each place, so prepare a second plan too."],
    both: ["Scholarship first, paid place as plan B", "Prepare one set of documents and use it twice: for the state-funded place, and for direct admission to a university if the scholarship does not come."],
    contract: ["Direct admission, paid place", "You apply straight to the university and pay tuition. You don't have to wait for the scholarship round. Ask the university for the current price and dates in writing."],
  };
  return { score, route, routeTitle: text[route][0], routeText: text[route][1], steps, selfReady: score >= 85 };
}
