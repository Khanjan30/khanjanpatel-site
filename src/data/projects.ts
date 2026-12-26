// Every project on the site lives here. Add one by copying a block.
export type Project = { name: string; line: string; status: string; what: string; did: string; result: string; link?: string; linkText?: string; jump?: string };

export const recent: Project[] = [
  // these two have their own sections, so their rows jump down the page
  { name: 'Resilus', status: 'Startup', line: 'Helping apartment owners get ready before a disaster, and recover after one.', what: '', did: '', result: '', jump: 'resilus' },
  { name: 'Grid Pulse', status: 'Live', line: 'Tomorrow’s electricity demand for New York, forecast every day.', what: '', did: '', result: '', jump: 'peak' },
  { name: 'ChainScope', status: 'In use', line: 'Who makes money in energy, and how? An agent that maps the whole chain.',
    what: 'An AI agent that maps the energy technology value chain, explains how each business earns, and compares competitors at every stage.',
    did: 'My own idea, built for a Cornell Tech course on AI agents. It starts from the bottleneck and works outward.',
    result: 'Classmates use it to learn how the energy business works.' },
  { name: 'Kilowatch', status: 'Team project', line: 'How might homes use energy better?',
    what: 'A Cornell Tech Product Studio project about how homes use energy.',
    did: 'I ran stakeholder interviews and industry research, and presented the riskiest assumptions behind the idea.',
    result: 'Presented at Maker Day, November 2026.' },
];

export const earlier: Project[] = [
  { name: 'Project Helios', status: 'Finance', line: 'A solar project that looked good until I ran the numbers.',
    what: 'An investment case for a solar project, tying expected power output to cash flow.',
    did: 'I built the financial model and tested whether the project earned back its cost.',
    result: 'My recommendation: do not invest.' },
  { name: 'TableSplit', status: 'Concept', line: 'Split the bill without the awkward part.',
    what: 'An app idea for restaurants and bars that lets friends share a bill from their phones.',
    did: 'I interviewed people who split bills often and reshaped the idea around what they told me.',
    result: 'The concept moved from scanning a code to sharing by text message, which takes fewer steps.' },
  { name: 'Shivaay Luxury Living', status: 'Consulting', line: 'Every lead at a furniture showroom, followed to the sale.',
    what: 'Analytics for a high-end furniture showroom with long buying cycles.',
    did: 'I brought scattered sales records into one model and built the dashboards on top.',
    result: 'The owners can see which clients and pieces bring in revenue, and match stock to what sells.' },
  { name: 'Artistry Café', status: 'Consulting', line: 'A café’s first full view of its own business.',
    what: 'A sales database and dashboards for a café.',
    did: 'I set up one source for daily revenue, best and slowest sellers, and stock.',
    result: 'The owners now review the numbers on a regular schedule.' },
];
