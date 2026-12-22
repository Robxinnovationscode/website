import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { ENGINEERING_LIFECYCLE_STAGES } from '../src/common/constants';

const prisma = new PrismaClient();

const ROLE_DEFS = [
  ['CEO', 'Overall company administration and approvals'],
  ['CTO', 'Technology, hardware, and engineering leadership'],
  ['COO', 'Operations, cloud infrastructure, and networking'],
  ['HR', 'Recruitment, internships, and people operations'],
  ['PROJECT_MANAGER', 'Project execution and team coordination'],
  ['PROJECT_LEADER', 'Project-level task distribution and review'],
  ['EMPLOYEE', 'Assigned project execution and reporting'],
  ['MENTOR', 'Internship supervision and submission review'],
  ['INTERN', 'Training, tasks, and project submissions'],
  ['CLIENT', 'External approved project visibility'],
  ['APPLICANT', 'Recruitment application tracking'],
] as const;

const PERMISSION_DEFS = [
  ['employee.manage', 'Create, update, and deactivate employee accounts'],
  ['project.create', 'Create new engineering and client projects'],
  ['project.manage_members', 'Add or remove members in authorized projects'],
  ['task.delegate', 'Delegate tasks and subtasks within authorized projects'],
  ['task.review', 'Review, approve, or request revision on submissions'],
  ['document.manage', 'Upload, organize, and download company documents'],
  ['export.excel_db', 'Sync and download the multi-sheet Excel database workbook'],
  ['export.word_report', 'Generate Word (.docx) reports into Drive folders'],
  ['enquiry.manage', 'View and update CRM enquiries'],
  ['audit.view', 'View security audit logs'],
] as const;

const DEPARTMENTS = [
  ['EXEC', 'Executive & Leadership', 'Company direction, strategy, and approvals'],
  ['ROBO', 'Robotics & Software Systems', 'ROS 2, Nav2, SLAM, autonomy, and fleet integration'],
  ['HW', 'Hardware & Embedded Systems', 'ESP32, STM32, custom PCBs, and electronics'],
  ['MECH', 'Mechanical & CAD Engineering', '3D CAD, assemblies, actuators, and rapid prototyping'],
  ['AIML', 'AI / ML & Perception', 'Computer vision, sensor fusion, RAG, and predictive AI'],
  ['CLOUD', 'Cloud & Operations', 'Infrastructure, networking, APIs, and deployment'],
  ['HR', 'HR & People Operations', 'Recruitment, internships, and team enablement'],
] as const;

const TEAM = [
  { code: 'SR-EMP-001', name: 'Jayvikram Durairaja', email: 'jayvikram@standalonerobotics.in', designation: 'CEO & Lead Developer | Robotics & Software Systems Lead', dept: 'EXEC', role: 'CEO', accountType: 'DIRECTOR' },
  { code: 'SR-EMP-002', name: 'Kabelesh T.S.', email: 'kabelesh@standalonerobotics.in', designation: 'CTO – Hardware & Embedded Systems Lead', dept: 'HW', role: 'CTO', accountType: 'DIRECTOR' },
  { code: 'SR-EMP-003', name: 'Naren M.K.', email: 'naren@standalonerobotics.in', designation: 'COO – Cloud Infrastructure & Networking', dept: 'CLOUD', role: 'COO', accountType: 'DIRECTOR' },
  { code: 'SR-EMP-004', name: 'Paul Jesray', email: 'paul@standalonerobotics.in', designation: 'HR & People Operations Lead', dept: 'HR', role: 'HR', accountType: 'EMPLOYEE' },
  { code: 'SR-EMP-005', name: 'Thaneshwar V.S.', email: 'thaneshwar@standalonerobotics.in', designation: 'Embedded Systems & Hardware Engineer', dept: 'HW', role: 'EMPLOYEE', accountType: 'EMPLOYEE' },
  { code: 'SR-EMP-006', name: 'Arvind Krishnamoorthy', email: 'arvind@standalonerobotics.in', designation: 'Mechanical Design Engineer', dept: 'MECH', role: 'EMPLOYEE', accountType: 'EMPLOYEE' },
  { code: 'SR-EMP-007', name: 'Saran', email: 'saran@standalonerobotics.in', designation: 'CAD Design Engineer', dept: 'MECH', role: 'EMPLOYEE', accountType: 'EMPLOYEE' },
  { code: 'SR-EMP-008', name: 'Sarvesh', email: 'sarvesh@standalonerobotics.in', designation: 'Robotics Engineer', dept: 'ROBO', role: 'EMPLOYEE', accountType: 'EMPLOYEE' },
  { code: 'SR-EMP-009', name: 'Survesh Chandru', email: 'survesh@standalonerobotics.in', designation: 'AI/ML Developer', dept: 'AIML', role: 'EMPLOYEE', accountType: 'EMPLOYEE' },
  { code: 'SR-EMP-010', name: 'Sujeeth D.S.', email: 'sujeeth@standalonerobotics.in', designation: 'Software Developer', dept: 'CLOUD', role: 'EMPLOYEE', accountType: 'EMPLOYEE' },
];

async function main() {
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'ChangeMe@2026';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);
  const driveRoot = path.resolve(process.cwd(), process.env.DRIVE_ROOT || '../drive');

  // Ensure Drive base folder hierarchy
  for (const rel of [
    'Database',
    'Company Documents/Policies',
    'Company Documents/Templates',
    'Company Documents/Reports',
    'Employees',
    'Internships/Applications',
    'Internships/Submissions',
    'Internships/Certificates',
    'Projects',
    'Clients',
    'Enquiries',
  ]) {
    fs.mkdirSync(path.join(driveRoot, rel), { recursive: true });
  }

  // 1. Seed Roles & Permissions
  const roleMap = new Map<string, string>();
  for (const [name, description] of ROLE_DEFS) {
    const r = await prisma.role.upsert({
      where: { name },
      update: { description },
      create: { name, description, isSystem: true },
    });
    roleMap.set(name, r.id);
  }
  const permMap = new Map<string, string>();
  for (const [code, description] of PERMISSION_DEFS) {
    const p = await prisma.permission.upsert({
      where: { code },
      update: { description },
      create: { code, description },
    });
    permMap.set(code, p.id);
  }
  const ceoRoleId = roleMap.get('CEO')!;
  for (const permId of permMap.values()) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: ceoRoleId, permissionId: permId } },
      update: {},
      create: { roleId: ceoRoleId, permissionId: permId },
    });
  }

  // 2. Seed Departments
  const deptMap = new Map<string, string>();
  for (const [code, name, description] of DEPARTMENTS) {
    const d = await prisma.department.upsert({
      where: { code },
      update: { name, description },
      create: { code, name, description },
    });
    deptMap.set(code, d.id);
  }

  // 3. Seed Users & Employee Profiles
  const userMap = new Map<string, string>();
  const profileMap = new Map<string, string>();
  for (const member of TEAM) {
    const user = await prisma.user.upsert({
      where: { email: member.email },
      update: {
        fullName: member.name,
        accountType: member.accountType,
        accountStatus: 'ACTIVE',
      },
      create: {
        email: member.email,
        fullName: member.name,
        passwordHash,
        accountType: member.accountType,
        accountStatus: 'ACTIVE',
        emailVerified: true,
      },
    });
    userMap.set(member.code, user.id);

    const roleId = roleMap.get(member.role)!;
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId } },
      update: {},
      create: { userId: user.id, roleId },
    });

    const profile = await prisma.employeeProfile.upsert({
      where: { employeeCode: member.code },
      update: {
        designation: member.designation,
        departmentId: deptMap.get(member.dept) || null,
      },
      create: {
        userId: user.id,
        employeeCode: member.code,
        designation: member.designation,
        departmentId: deptMap.get(member.dept) || null,
        status: 'ACTIVE',
      },
    });
    profileMap.set(member.code, profile.id);
    fs.mkdirSync(path.join(driveRoot, 'Employees', member.code, 'Documents'), {
      recursive: true,
    });
  }

  // Set reporting managers (CEO -> team)
  const ceoProfileId = profileMap.get('SR-EMP-001')!;
  for (const member of TEAM) {
    if (member.code !== 'SR-EMP-001') {
      await prisma.employeeProfile.update({
        where: { employeeCode: member.code },
        data: { reportingManagerId: ceoProfileId },
      });
    }
  }

  // 4. Seed one realistic demo project showcasing the full vertical slice
  const projectCode = 'SR-PRJ-2026-001';
  const existingProject = await prisma.project.findUnique({ where: { projectCode } });
  if (!existingProject) {
    const ceoId = userMap.get('SR-EMP-001')!;
    const ctoId = userMap.get('SR-EMP-002')!;
    const roboId = userMap.get('SR-EMP-008')!;
    const aimlId = userMap.get('SR-EMP-009')!;
    const embId = userMap.get('SR-EMP-005')!;
    const mechId = userMap.get('SR-EMP-006')!;
    const swId = userMap.get('SR-EMP-010')!;

    const project = await prisma.project.create({
      data: {
        projectCode,
        title: 'Autonomous Warehouse Material-Handling AMR',
        category: 'Autonomous Mobile Robots (AMR)',
        description:
          'Custom AMR platform with ROS 2/Nav2 autonomous navigation, LiDAR SLAM, custom STM32 motor controller PCB, and warehouse dispatch dashboard.',
        objectives:
          'Deliver prototype unit capable of 150 kg payload transport with obstacle avoidance and real-time fleet telemetry.',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        visibility: 'INTERNAL',
        clientName: 'Internal R&D Pilot',
        progressPercent: 0,
        startDate: new Date('2026-12-01'),
        targetDate: new Date('2027-03-31'),
        createdById: ceoId,
        managerId: ceoId,
        leaderId: ctoId,
        stages: {
          create: ENGINEERING_LIFECYCLE_STAGES.map((name, i) => ({
            stageOrder: i + 1,
            name,
            status: i === 0 ? 'COMPLETED' : i <= 2 ? 'IN_PROGRESS' : 'NOT_STARTED',
            ownerId: i === 1 ? mechId : i === 2 ? embId : ctoId,
          })),
        },
        members: {
          create: [
            { userId: ceoId, projectRole: 'PROJECT_MANAGER', canDelegate: true, canReview: true },
            { userId: ctoId, projectRole: 'PROJECT_LEADER', canDelegate: true, canReview: true },
            { userId: roboId, projectRole: 'MEMBER', canDelegate: true, canReview: false },
            { userId: aimlId, projectRole: 'MEMBER', canDelegate: false, canReview: false },
            { userId: embId, projectRole: 'MEMBER', canDelegate: false, canReview: false },
            { userId: mechId, projectRole: 'MEMBER', canDelegate: false, canReview: false },
            { userId: swId, projectRole: 'MEMBER', canDelegate: false, canReview: false },
          ],
        },
      },
      include: { stages: true },
    });

    for (const sub of ['Documents', 'Submissions', 'Reports']) {
      fs.mkdirSync(path.join(driveRoot, 'Projects', projectCode, sub), { recursive: true });
    }

    const reqStage = project.stages.find((s) => s.stageOrder === 1)!;
    const mechStage = project.stages.find((s) => s.stageOrder === 2)!;
    const roboStage = project.stages.find((s) => s.stageOrder === 5)!;

    // Task 1: Completed task (drives real weighted progress!)
    const t1 = await prisma.task.create({
      data: {
        taskCode: 'SR-TSK-0001',
        projectId: project.id,
        stageId: reqStage.id,
        title: 'Payload, Safety & Footprint Requirements Spec',
        description: 'Finalize operating aisle width, max payload (150 kg), LiDAR safety zone thresholds, and battery autonomy target.',
        priority: 'HIGH',
        status: 'COMPLETED',
        weight: 2,
        deadline: new Date('2026-12-10'),
        createdById: ceoId,
        assignedById: ctoId,
        reviewerId: ceoId,
        assignees: { create: [{ userId: mechId }] },
      },
    });
    await prisma.submission.create({
      data: {
        taskId: t1.id,
        submittedById: mechId,
        versionNumber: 1,
        notes: 'Initial requirements baseline approved with PSG STEP lab aisle specs.',
        status: 'APPROVED',
        reviewerId: ceoId,
        feedback: 'Looks solid. Proceed to CAD chassis layout.',
        reviewedAt: new Date('2026-12-11'),
      },
    });

    // Task 2: Submitted for review (CEO/CTO can review right away in demo!)
    const t2 = await prisma.task.create({
      data: {
        taskCode: 'SR-TSK-0002',
        projectId: project.id,
        stageId: roboStage.id,
        title: 'ROS 2 Nav2 Costmap & SLAM Bringup',
        description: 'Configure Slam Toolbox + Nav2 recovery behaviors using 2D LiDAR and wheel odometry simulation.',
        priority: 'HIGH',
        status: 'SUBMITTED_FOR_REVIEW',
        weight: 3,
        deadline: new Date('2026-12-28'),
        createdById: ctoId,
        assignedById: ctoId,
        reviewerId: ctoId,
        assignees: { create: [{ userId: roboId }] },
      },
    });
    await prisma.submission.create({
      data: {
        taskId: t2.id,
        submittedById: roboId,
        versionNumber: 1,
        notes: 'Uploaded Nav2 params YAML and Gazebo corridor test results.',
        githubUrl: 'https://github.com/standalonerobotics/amr-nav2-config',
        status: 'SUBMITTED',
      },
    });

    // Task 3: Delegated subtask (shows employee delegation right inside project!)
    await prisma.task.create({
      data: {
        taskCode: 'SR-TSK-0003',
        projectId: project.id,
        stageId: roboStage.id,
        parentTaskId: t2.id,
        title: 'Depth Camera Obstacle Classification Evaluation',
        description: 'Evaluate lightweight pallet/person detection model on edge hardware latency budget.',
        priority: 'MEDIUM',
        status: 'IN_PROGRESS',
        weight: 2,
        deadline: new Date('2027-01-05'),
        createdById: roboId,
        assignedById: roboId,
        reviewerId: roboId,
        assignees: { create: [{ userId: aimlId }] },
      },
    });

    // Task 4: Assigned hardware task
    await prisma.task.create({
      data: {
        taskCode: 'SR-TSK-0004',
        projectId: project.id,
        stageId: mechStage.id,
        title: 'Differential Drive Chassis CAD Assembly',
        description: 'Complete sheet-metal chassis CAD with mounting brackets for LiDAR, STM32 control enclosure, and battery pack.',
        priority: 'MEDIUM',
        status: 'ASSIGNED',
        weight: 3,
        deadline: new Date('2027-01-12'),
        createdById: ceoId,
        assignedById: ctoId,
        reviewerId: ctoId,
        assignees: { create: [{ userId: mechId }] },
      },
    });

    // Weighted progress: 2 / (2+3+2+3) = 20%
    await prisma.project.update({
      where: { id: project.id },
      data: { progressPercent: 20 },
    });

    await prisma.activityLog.create({
      data: {
        projectId: project.id,
        actorId: ceoId,
        entityType: 'PROJECT',
        entityId: project.id,
        action: 'PROJECT_SEEDED',
        description: `Initialized ${projectCode} with 8 engineering lifecycle phases, 7 team members, and 4 tasks.`,
      },
    });
  }

  // 5. Seed Demo Mentor, Intern, Client, Batch/Team, and CMS Content
  const mentorUser = await prisma.user.upsert({
    where: { email: 'mentor@standalonerobotics.in' },
    update: {},
    create: {
      email: 'mentor@standalonerobotics.in',
      fullName: 'Dr. Karthik Subramanian (Mentor)',
      passwordHash,
      accountType: 'MENTOR',
      accountStatus: 'ACTIVE',
      emailVerified: true,
      userRoles: { create: { roleId: roleMap.get('MENTOR')! } },
    },
  });

  const internUser = await prisma.user.upsert({
    where: { email: 'intern@standalonerobotics.in' },
    update: {},
    create: {
      email: 'intern@standalonerobotics.in',
      fullName: 'Ananya R. (Robotics Intern)',
      passwordHash,
      accountType: 'INTERN',
      accountStatus: 'ACTIVE',
      emailVerified: true,
      userRoles: { create: { roleId: roleMap.get('INTERN')! } },
    },
  });

  const clientUser = await prisma.user.upsert({
    where: { email: 'client@example.com' },
    update: {},
    create: {
      email: 'client@example.com',
      fullName: 'Raghav Menon (Apex Logistics)',
      passwordHash,
      accountType: 'CLIENT',
      accountStatus: 'ACTIVE',
      emailVerified: true,
      userRoles: { create: { roleId: roleMap.get('CLIENT')! } },
    },
  });

  const existingBatch = await prisma.internshipBatch.findUnique({
    where: { batchCode: 'SR-BATCH-2026-01' },
  });
  if (!existingBatch) {
    const ceoId = userMap.get('SR-EMP-001')!;
    const batch = await prisma.internshipBatch.create({
      data: {
        batchCode: 'SR-BATCH-2026-01',
        title: 'AI & Robotics – December 2026',
        description: 'Hands-on robotics, ROS 2, embedded firmware, and perception internship cohort.',
        positions: 'Robotics Intern, Embedded Intern, AI/ML Intern',
        capacity: 25,
        status: 'ACTIVE',
        startDate: new Date('2026-12-01'),
        endDate: new Date('2027-03-01'),
      },
    });
    const intProj = await prisma.project.create({
      data: {
        projectCode: 'SR-INT-2026-001',
        title: 'Intelligent Automation Team (Intern Cohort)',
        category: 'Internship Programme',
        description: 'Autonomous vision-guided sorting cell prototype.',
        status: 'IN_PROGRESS',
        visibility: 'INTERNAL',
        createdById: ceoId,
        managerId: ceoId,
        leaderId: mentorUser.id,
        members: {
          create: [
            { userId: mentorUser.id, projectRole: 'PROJECT_LEADER', canDelegate: true, canReview: true },
            { userId: internUser.id, projectRole: 'MEMBER', canDelegate: false, canReview: false },
          ],
        },
      },
    });
    const team = await prisma.internshipTeam.create({
      data: {
        batchId: batch.id,
        teamCode: 'SR-TEAM-001',
        name: 'Intelligent Automation Team',
        projectId: intProj.id,
        mentors: { create: [{ mentorId: mentorUser.id }] },
        members: { create: [{ userId: internUser.id }] },
        invites: {
          create: [{ code: 'SR-AIRO-2026', maxUses: 20, usedCount: 1, isActive: true }],
        },
      },
    });
    await prisma.task.create({
      data: {
        taskCode: 'SR-TSK-0005',
        projectId: intProj.id,
        title: 'YOLOv8 Conveyor Object Detection Benchmark',
        description: 'Benchmark frame rate and accuracy on sample warehouse parts dataset.',
        priority: 'MEDIUM',
        status: 'ASSIGNED',
        weight: 1,
        deadline: new Date('2027-01-15'),
        createdById: mentorUser.id,
        assignedById: mentorUser.id,
        reviewerId: mentorUser.id,
        assignees: { create: [{ userId: internUser.id }] },
      },
    });
    fs.mkdirSync(path.join(driveRoot, 'Projects', 'SR-INT-2026-001', 'Submissions'), {
      recursive: true,
    });
    void team;
  }

  const existingClient = await prisma.client.findUnique({ where: { clientCode: 'SR-CLI-001' } });
  if (!existingClient) {
    const ceoId = userMap.get('SR-EMP-001')!;
    const prj = await prisma.project.findUnique({ where: { projectCode: 'SR-PRJ-2026-001' } });
    const client = await prisma.client.create({
      data: {
        clientCode: 'SR-CLI-001',
        userId: clientUser.id,
        contactName: 'Raghav Menon',
        companyName: 'Apex Logistics Pvt. Ltd.',
        email: 'client@example.com',
        phone: '+91 98400 11223',
        orgDetails: 'Warehouse & Fulfillment Automation Partner',
      },
    });
    if (prj) {
      const cp = await prisma.clientProject.create({
        data: {
          clientId: client.id,
          projectId: prj.id,
          scope: '150 kg Autonomous Mobile Robot pilot deployment for Bay-A material handling.',
          showTeam: true,
        },
      });
      await prisma.projectUpdate.create({
        data: {
          clientProjectId: cp.id,
          projectId: prj.id,
          title: 'Phase 1 Requirements Baseline Approved',
          summary: 'Aisle dimensions, 150 kg payload envelope, and LiDAR safety zones finalized.',
          milestoneName: 'Requirement Analysis',
          status: 'APPROVED',
          authorId: ceoId,
          approvedById: ceoId,
          approvedAt: new Date(),
        },
      });
    }
  }

  // Initial Website CMS Sections
  const cmsDefaults = [
    {
      sectionKey: 'hero',
      title: 'Homepage Hero',
      payloadJson: JSON.stringify({
        eyebrow: 'Robot-as-a-Service · Autonomous Systems · Industrial Automation',
        headline: 'Engineering intelligent robotics.',
        highlight: 'Automating the real world.',
        subtitle:
          'From autonomous systems to intelligent industrial automation, we engineer technologies that transform how businesses operate.',
      }),
    },
    {
      sectionKey: 'about',
      title: 'About Standalone Robotics',
      payloadJson: JSON.stringify({
        lead: 'Standalone Robotics Pvt. Ltd. specializes in Robot-as-a-Service (RaaS), autonomous systems and industrial automation. We develop and deploy intelligent robotic solutions for manufacturing and industrial applications, integrating AI, machine vision, IoT, robotic manipulators and advanced automation.',
      }),
    },
    {
      sectionKey: 'careers',
      title: 'Open Positions & Internships',
      payloadJson: JSON.stringify({
        positions: [
          'Robotics internship',
          'Mechanical design internship',
          'Embedded systems internship',
          'AI/ML internship',
          'Software development internship',
          'Engineering job',
          'Research opportunity',
        ],
      }),
    },
    {
      sectionKey: 'contact',
      title: 'Contact Information',
      payloadJson: JSON.stringify({
        email: 'contact@standalonerobotics.in',
        notificationEmail: 'standalonerobotics@gmail.com',
        whatsapp: '+91 98842 99100',
        registeredOffice: 'No. 39, C.N. Krishnasamy Road, Chepauk, Chennai, Tamil Nadu 600005',
        workingOffice: 'PSG STEP E-Lab, E-Block, 3rd Floor, PSG College of Technology, Peelamedu, Coimbatore 641004',
      }),
    },
  ];
  for (const c of cmsDefaults) {
    await prisma.websiteContent.upsert({
      where: { sectionKey: c.sectionKey },
      update: {},
      create: { ...c, updatedBy: 'jayvikram@standalonerobotics.in' },
    });
  }

  console.log('Seed complete: 11 roles, 7 departments, 10 employees, mentor, intern, client, batch/team, CMS.');
  console.log(`Dev login default password: ${defaultPassword}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
