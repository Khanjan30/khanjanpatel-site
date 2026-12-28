// Every project on the site lives here. Add one by copying a block.
export type Project = { name: string; line: string; status: string; what: string; did: string; result: string; link?: string; linkText?: string; jump?: string };

export const recent: Project[] = [
  // these two have their own sections, so their rows jump down the page
  { name: 'Resilus', status: 'Startup', line: 'How do apartment owners prepare for a disaster, and pay for it?', what: '', did: '', result: '', jump: 'resilus' },
  { name: 'Grid Pulse', status: 'Live', line: 'How much power will New York need tomorrow?', what: '', did: '', result: '', jump: 'peak' },
  { name: 'ChainScope', status: 'In use', line: 'Who makes money in energy, and how?',
    what: 'An AI agent that maps the energy industry from end to end. It shows how each type of business earns money and who it competes with.',
    did: 'I designed and built it for a Cornell Tech course on AI agents. It starts at the industry’s bottlenecks and works outward from there.',
    result: 'Cornell Tech classmates use it to get up to speed on energy and climate technology.' },
  { name: 'Kilowatch', status: 'Tested', line: 'Is your landlord’s energy fee fair?',
    what: 'For New Yorkers who pay their landlord a flat energy fee and never see a bill. Kilowatch compares the fee with similar homes and drafts a letter to the landlord.',
    did: 'On a team of four, I ran interviews and industry research, and presented our experiments. We set a pass mark for each test before running it.',
    result: '42 of 70 renters paid over 10% more than a similar home. Of 21 offered a letter, 13 sent it. Whether landlords lower the fee is still open.' },
];

export const earlier: Project[] = [
  { name: 'Project Helios', status: 'Finance', line: 'Does a home solar project pay for itself over 30 years?',
    what: 'A Cornell Tech finance case on whether a homeowner should invest in rooftop solar.',
    did: 'With four classmates, I modeled 30 years of cash flow: panel output, electricity prices, tax credits and replacement costs.',
    result: 'The main lesson: policy can matter as much as sunshine. A change in how the utility pays for extra power could change the answer.' },
  { name: 'TableSplit', status: 'Concept', line: 'Why is splitting a bill still awkward?',
    what: 'An app concept that lets friends split a restaurant or bar bill from their phones.',
    did: 'I interviewed people who split bills often, then redesigned the idea around what got in their way.',
    result: 'The design moved from scanning a code to sharing by text message, because it takes fewer steps.' },
  { name: 'Shivaay Luxury Living', status: 'Consulting', line: 'Which clients and pieces drive a luxury showroom?',
    what: 'Sales analytics for a high-end furniture showroom, where clients take their time before they buy.',
    did: 'I combined scattered sales records into one model and built dashboards that follow each lead to the sale.',
    result: 'The owners can see where revenue comes from and stock what sells.' },
  { name: 'Artistry Café', status: 'Consulting', line: 'What is a café really earning from its menu?',
    what: 'A sales database and dashboards that gave the café its first full view of the business.',
    did: 'I built one source for daily revenue, best and slowest sellers, and stock levels.',
    result: 'The owners now review their numbers on a regular schedule.' },
];
