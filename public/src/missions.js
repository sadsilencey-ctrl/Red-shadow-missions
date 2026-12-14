export const MISSIONS = [
  {
    id: "observe",
    title: "Notice the details",
    description: "Take a five-minute walk and notice three things you have never paid attention to before.",
    category: "Awareness",
    xp: 40
  },
  {
    id: "kindness",
    title: "Quiet act of kindness",
    description: "Do one small, safe favor for someone without expecting anything in return.",
    category: "Good deeds",
    xp: 50
  },
  {
    id: "learn",
    title: "Decode something new",
    description: "Spend ten minutes learning a new word, fact, or practical skill from a trusted source.",
    category: "Learning",
    xp: 45
  },
  {
    id: "reset",
    title: "Reset your space",
    description: "Tidy one small area where you live or work, then take a moment to enjoy the result.",
    category: "Wellbeing",
    xp: 35
  },
  {
    id: "connect",
    title: "Make a real connection",
    description: "Send a thoughtful, pressure-free message to someone you care about.",
    category: "Connection",
    xp: 40
  }
];

export const DAILY_TEMPLATES = [
  { title: "Daily: Look closer", description: "Find a small detail in your surroundings that makes you smile.", xp: 25 },
  { title: "Daily: Take a breather", description: "Step away from a screen for five minutes and stretch or get some fresh air.", xp: 30 },
  { title: "Daily: Pass it on", description: "Share one useful tip, kind thought, or recommendation with someone.", xp: 35 }
];

export function dailyMissionId(date, index) {
  return `daily:${date}:${index}`;
}

export function resolveMission(id) {
  const mission = MISSIONS.find((item) => item.id === id);
  if (mission) return mission;
  const match = /^daily:(\d{4}-\d{2}-\d{2}):([0-2])$/.exec(id);
  if (!match) return null;
  const template = DAILY_TEMPLATES[Number(match[2])];
  return { ...template, id, category: "Daily" };
}

export function getDailyMissions(date = new Date().toISOString().slice(0, 10)) {
  return DAILY_TEMPLATES.map((mission, index) => ({
    ...mission,
    id: dailyMissionId(date, index),
    category: "Daily"
  }));
}

export function getLevel(xp) {
  return Math.floor(Math.max(0, xp) / 100) + 1;
}
