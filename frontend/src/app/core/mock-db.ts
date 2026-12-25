import { ActivityItem, Customer, CustomerStatus, Order, OrderStatus, Plan, PLAN_PRICE, PLANS, User } from './models';

/**
 * In-browser demo database. Generates realistic sample data once (seeded, so it is the same
 * for every visitor) and keeps visitor edits in localStorage so the demo feels real.
 */
export interface DemoDb {
  users: (User & { password: string })[];
  customers: Customer[];
  orders: Order[];
  activity: ActivityItem[];
}

const KEY = 'pulseboard.demo.v1';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const COMPANIES = [
  'Northwind Labs', 'Brightpath Media', 'Cobalt Logistics', 'Fernhill Dental', 'Harbor & Co', 'Ironleaf Studio',
  'Juniper Health', 'Kestrel Analytics', 'Lumen Retail', 'Maple Freight', 'Nimbus Cloud', 'Oakridge Realty',
  'Pinecrest Legal', 'Quartz Fintech', 'Redwood Foods', 'Sablewave Audio', 'Tidal Fitness', 'Umbra Security',
  'Vantage Motors', 'Willow Education', 'Xenon Robotics', 'Yarrow Pharma', 'Zephyr Travel', 'Alder Insurance',
  'Bluebird Events', 'Crescent Bakery', 'Driftwood Hotels', 'Ember Coffee', 'Falcon Courier', 'Granite Build',
  'Hazel Clinics', 'Indigo Print', 'Jade Interiors', 'Keystone HR', 'Lark Marketing', 'Meridian Energy',
  'Nova Pets', 'Orchid Spa', 'Prism Optics', 'Quill Publishing', 'Riverstone Farms', 'Summit Outdoors',
  'Topaz Jewelry', 'Upland Coffee', 'Verde Gardens', 'Westgate Storage', 'Yellowtail Sushi', 'Zenith Gym',
  'Aurora Solar', 'Beacon Tutors', 'Cedar Accounting', 'Delta Auto Parts', 'Evergreen Vet', 'Foxglove Florists',
  'Gemini Games', 'Horizon Telecom', 'Ivory Weddings', 'Jasper Tools', 'Kinetic Physio', 'Lotus Yoga',
];
const FIRST = ['Sarah', 'James', 'Ayesha', 'Daniel', 'Maria', 'Omar', 'Emily', 'Lucas', 'Fatima', 'Noah', 'Sofia', 'Ethan', 'Hina', 'Liam', 'Chloe', 'Bilal'];
const LAST = ['Khan', 'Smith', 'Garcia', 'Ahmed', 'Brown', 'Rossi', 'Miller', 'Malik', 'Wilson', 'Silva', 'Taylor', 'Hassan'];
const COUNTRIES = ['United States', 'United Kingdom', 'Canada', 'Germany', 'Australia', 'UAE', 'Pakistan', 'Netherlands', 'Saudi Arabia', 'Ireland'];

function iso(d: Date) {
  return d.toISOString();
}

export function createSeed(): DemoDb {
  const r = rng(42);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000 - Math.floor(r() * 86400000));

  const users: DemoDb['users'] = [
    { id: 1, name: 'Admin User', email: 'admin@pulseboard.dev', role: 'Admin', password: 'Admin@123', isActive: true, lastLoginAt: iso(daysAgo(0)), createdAt: iso(daysAgo(400)) },
    { id: 2, name: 'Mia Manager', email: 'manager@pulseboard.dev', role: 'Manager', password: 'Manager@123', isActive: true, lastLoginAt: iso(daysAgo(1)), createdAt: iso(daysAgo(300)) },
    { id: 3, name: 'Victor Viewer', email: 'viewer@pulseboard.dev', role: 'Viewer', password: 'Viewer@123', isActive: true, lastLoginAt: iso(daysAgo(3)), createdAt: iso(daysAgo(200)) },
  ];
  for (let i = 4; i <= 10; i++) {
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    users.push({
      id: i, name, email: `${name.toLowerCase().replace(' ', '.')}${i}@pulseboard.dev`,
      role: pick(['Manager', 'Viewer', 'Viewer'] as const), password: 'Welcome@123',
      isActive: r() > 0.15, lastLoginAt: r() > 0.2 ? iso(daysAgo(Math.floor(r() * 30))) : null, createdAt: iso(daysAgo(30 + Math.floor(r() * 300))),
    });
  }

  const customers: Customer[] = COMPANIES.map((company, i) => {
    const plan: Plan = pick(['Starter', 'Starter', 'Pro', 'Pro', 'Pro', 'Business', 'Business', 'Enterprise']);
    const roll = r();
    const status: CustomerStatus = roll < 0.8 ? 'Active' : roll < 0.92 ? 'Trial' : 'Churned';
    const contactName = `${pick(FIRST)} ${pick(LAST)}`;
    return {
      id: i + 1, company, contactName,
      email: `${contactName.split(' ')[0].toLowerCase()}@${company.toLowerCase().replace(/[^a-z]/g, '')}.com`,
      country: pick(COUNTRIES), plan, status,
      mrr: status === 'Active' ? PLAN_PRICE[plan] : 0,
      // skewed toward recent dates so the demo shows a growing business
      createdAt: iso(daysAgo(Math.floor(360 * r() ** 1.5))),
    };
  });

  const orders: Order[] = [];
  let n = 1000;
  for (let d = 364; d >= 0; d--) {
    // order volume grows over the year: about 1 a day a year ago, about 3 a day now
    const expected = 1 + 2 * ((364 - d) / 364);
    const perDay = Math.floor(expected + r() - 0.5 + (r() - 0.5));
    for (let k = 0; k < Math.max(0, perDay); k++) {
      const c = pick(customers);
      const roll = r();
      const status: OrderStatus = roll < 0.82 ? 'Paid' : roll < 0.91 ? 'Pending' : roll < 0.97 ? 'Failed' : 'Refunded';
      // growth curve: recent months skew to higher plans
      const plan: Plan = r() < (365 - d) / 900 ? pick(['Business', 'Enterprise'] as const) : c.plan;
      orders.push({
        id: orders.length + 1, number: `INV-${++n}`, customerId: c.id, customerName: c.company,
        plan, amount: PLAN_PRICE[plan], status, createdAt: iso(daysAgo(d)),
      });
    }
  }
  orders.reverse();

  const actions = [
    ['updated customer', () => pick(customers).company],
    ['marked order as paid', () => `INV-${1000 + Math.ceil(r() * (n - 1000))}`],
    ['created customer', () => pick(customers).company],
    ['changed plan to Business for', () => pick(customers).company],
    ['invited user', () => `${pick(FIRST)} ${pick(LAST)}`],
    ['exported report', () => 'Monthly revenue'],
  ] as const;
  const activity: ActivityItem[] = Array.from({ length: 25 }, (_, i) => {
    const [action, target] = pick(actions);
    return { id: i + 1, userName: pick(users.slice(0, 5)).name, action, target: target(), createdAt: iso(new Date(now.getTime() - i * 3.3 * 3600000)) };
  });

  return { users, customers, orders, activity };
}

export function loadDb(): DemoDb {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DemoDb;
  } catch { /* storage unavailable: fall through to fresh seed */ }
  return createSeed();
}

export function saveDb(db: DemoDb) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore */ }
}

export function resetDb(): DemoDb {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  return createSeed();
}
