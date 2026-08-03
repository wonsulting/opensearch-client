import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./dev.db" });
const prisma = new PrismaClient({ adapter });

async function main() {
  // --- Channels (the three from the one-pager) --------------------------
  const channels = [
    {
      key: "hiring-now",
      name: "Active Job Postings — Hiring Now",
      emoji: "🔥",
      sortOrder: 1,
      consentOnReact: true,
      description:
        "Roles sourced directly from recruiters, hiring managers, and founders in our network who are hiring ASAP. React to a role to have your resume shared with the recruiter.",
    },
    {
      key: "weekly",
      name: "Active Weekly Job Postings",
      emoji: "🗓️",
      sortOrder: 2,
      consentOnReact: false,
      description:
        "Curated live roles from LinkedIn, Indeed, JobBoardAI and similar that are actively hiring. Apply to these directly — go after the ones that fit.",
    },
    {
      key: "resources",
      name: "Other Resources",
      emoji: "📚",
      sortOrder: 3,
      consentOnReact: false,
      description:
        "Guides, trainings, tips and tools shared by the Wonsulting team — founders, coaches, and others — to support your active search.",
    },
  ];

  for (const c of channels) {
    await prisma.channel.upsert({ where: { key: c.key }, update: c, create: c });
  }

  // --- Admin (you) ------------------------------------------------------
  const admin = await prisma.user.upsert({
    where: { email: "jonathan@wonsulting.com" },
    update: { role: "ADMIN", status: "ACTIVE" },
    create: {
      email: "jonathan@wonsulting.com",
      firstName: "Jonathan",
      lastName: "Javier",
      role: "ADMIN",
      status: "ACTIVE",
    },
  });

  // --- Sample members ---------------------------------------------------
  const sampleMembers = [
    { email: "maria.client@example.com", firstName: "Maria", lastName: "Santos" },
    { email: "david.client@example.com", firstName: "David", lastName: "Nguyen" },
    { email: "aisha.client@example.com", firstName: "Aisha", lastName: "Khan" },
  ];
  const members = [];
  for (const m of sampleMembers) {
    members.push(
      await prisma.user.upsert({
        where: { email: m.email },
        update: {},
        create: {
          ...m,
          role: "MEMBER",
          status: "ACTIVE",
          onboardedAt: new Date(),
          resumeUrl: "/sample-resume.pdf",
          resumeName: `${m.firstName}_${m.lastName}_Resume.pdf`,
        },
      }),
    );
  }

  // --- Sample posts -----------------------------------------------------
  const hiringNow = await prisma.channel.findUniqueOrThrow({ where: { key: "hiring-now" } });
  const weekly = await prisma.channel.findUniqueOrThrow({ where: { key: "weekly" } });
  const resources = await prisma.channel.findUniqueOrThrow({ where: { key: "resources" } });

  // Only seed posts once (skip if the channels already have content).
  const existingPosts = await prisma.post.count();
  if (existingPosts === 0) {
    const hiring1 = await prisma.post.create({
      data: {
        channelId: hiringNow.id,
        authorId: admin.id,
        title: "Associate Product Manager",
        company: "Ramp",
        location: "New York, NY (Hybrid)",
        body: "Recruiter is hiring ASAP. Great fit for career switchers with 1–3 yrs experience. React if you're interested and we'll send your resume over directly.",
      },
    });
    await prisma.post.create({
      data: {
        channelId: hiringNow.id,
        authorId: admin.id,
        title: "Data Analyst (Entry Level)",
        company: "Notion",
        location: "Remote (US)",
        body: "Founder connection — moving fast. SQL + a portfolio project goes a long way here.",
      },
    });

    await prisma.post.create({
      data: {
        channelId: weekly.id,
        authorId: admin.id,
        title: "Customer Success Manager",
        company: "HubSpot",
        location: "Remote",
        body: "Curated from LinkedIn — actively hiring. Apply directly using the link.",
        applyUrl: "https://www.linkedin.com/jobs/",
      },
    });
    await prisma.post.create({
      data: {
        channelId: weekly.id,
        authorId: admin.id,
        title: "Marketing Coordinator",
        company: "Canva",
        location: "Austin, TX",
        body: "Strong entry point into marketing. Apply this week — postings move fast.",
        applyUrl: "https://www.indeed.com/",
      },
    });

    await prisma.post.create({
      data: {
        channelId: resources.id,
        authorId: admin.id,
        title: "The Wonsulting Resume Template",
        body: "Our proven resume framework used to land offers at top companies. Make a copy and tailor it per role.",
        applyUrl: "https://www.wonsulting.com/",
      },
    });
    await prisma.post.create({
      data: {
        channelId: resources.id,
        authorId: admin.id,
        title: "Networking Message Scripts",
        body: "Copy-paste cold outreach templates for recruiters and hiring managers that actually get replies.",
      },
    });

    // A couple of reactions on the first Hiring Now role, to show consent list.
    await prisma.reaction.createMany({
      data: [
        { postId: hiring1.id, userId: members[0].id },
        { postId: hiring1.id, userId: members[1].id },
      ],
    });
  }

  console.log("Seed complete: 3 channels, admin, sample members and posts.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
