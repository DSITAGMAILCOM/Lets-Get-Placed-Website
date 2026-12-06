/**
 * HireTrack AI — Seed Data Fixtures (Milestone 6 Spec)
 * - Strictly 2 Admin accounts (enforcing 2-Admin Cap)
 * - Active & dormant Students (for Admin "Who Has Come" vs "Who Has Not Come" attendance telemetry)
 * - Active & dormant Recruiters + structured Corporate Job Descriptions
 * - Pre-populated Kanban applications & scheduled interviews
 */

export const INITIAL_ADMINS = [
  {
    id: 'adm-1',
    name: 'Dr. Meera Iyer',
    email: 'meera.iyer@hiretrack.ai',
    role: 'ADMIN',
    designation: 'Dean of Placement & AI Governance',
    lastLoginAt: '2026-12-05T11:42:00+05:30',
    createdAt: '2026-09-01T09:00:00+05:30',
    status: 'ACTIVE',
  },
  {
    id: 'adm-2',
    name: 'Vikramaditya Rao',
    email: 'vikram.rao@hiretrack.ai',
    role: 'ADMIN',
    designation: 'Platform Operations Lead',
    lastLoginAt: '2026-12-05T10:15:00+05:30',
    createdAt: '2026-09-01T09:10:00+05:30',
    status: 'ACTIVE',
  },
];

export const INITIAL_STUDENTS = [
  {
    id: 'stu-1',
    name: 'Aarav Sharma',
    anonymizedId: 'CAND-4821',
    email: 'aarav.sharma@iitb.ac.in',
    role: 'STUDENT',
    branch: 'B.Tech Computer Science & Engineering (2027)',
    branchCode: 'CSE',
    batch: '2027',
    backlogs: 0,
    cgpa: '9.12',
    phone: '+91 98201 44512',
    githubUrl: 'https://github.com/tiangolo/fastapi',
    portfolioUrl: 'https://aarav-sharma.dev',
    achievements: [
      'Smart India Hackathon 2025 Finalist — Built real-time document NLP pipeline',
      'Top 3% in Campus DSA & Systems Placement Cohort (400+ students)',
    ],
    resumeVerified: true,
    indexedInFaiss: true,
    lastLoginAt: '2026-12-05T11:50:00+05:30',
    createdAt: '2026-10-12T14:20:00+05:30',
    status: 'ACTIVE',
    rawResumeText: `Aarav Sharma
aarav.sharma@iitb.ac.in | +91 98201 44512 | Bangalore, India | https://github.com/aarav-dev
Summary: Final-year CS undergraduate passionate about scalable FastAPI backends, NLP pipelines, vector search, and React interfaces. He built low-latency ML microservices during his summer internship.
Education: B.Tech in Computer Science, IIT Bombay (2023–2027) — CGPA 9.12/10
Experience:
- Backend & AI Intern at FinPulse Technologies (May 2026 – Jul 2026): Engineered FastAPI microservices with PostgreSQL, spaCy NER redaction, and Scikit-learn TF-IDF ranking cutting screening latency by 62%.
Projects:
- Semantic Resume Screener: Built hybrid search using Hugging Face embeddings, Faiss IndexFlatIP, LangChain + Groq, and React + Tailwind CSS dashboard.
- Distributed Task Queue: Implemented Python + Redis async worker pool with Docker Compose observability.`,
    redactedSummary:
      'Final-year CS undergraduate focused on scalable FastAPI backends, NLP pipelines, vector search, and React interfaces. Built low-latency ML microservices during summer internship.',
    verifiedSkills: [
      'Python',
      'FastAPI',
      'React',
      'PostgreSQL',
      'spaCy',
      'Scikit-learn',
      'Hugging Face',
      'Faiss',
      'LangChain',
      'Tailwind CSS',
      'Docker',
      'Redis',
    ],
    education: [
      {
        id: 'edu-1',
        degree: 'B.Tech in Computer Science & Engineering',
        institution: 'Indian Institute of Technology (Redacted Campus)',
        period: '2023 – 2027',
        score: '9.12 / 10.0',
      },
    ],
    experiences: [
      {
        id: 'exp-1',
        role: 'Backend & AI Engineering Intern',
        org: 'FinPulse Technologies',
        duration: 'May 2026 – Jul 2026',
        highlights:
          'Engineered FastAPI REST services backed by PostgreSQL, spaCy NER PII redaction, and Scikit-learn TF-IDF ranking pipelines, reducing manual triage latency by 62%.',
      },
    ],
    projects: [
      {
        id: 'prj-1',
        title: 'Hybrid Semantic Search & AI Copilot Platform',
        tech: ['Python', 'FastAPI', 'Hugging Face', 'Faiss', 'LangChain', 'React'],
        description:
          'Designed 500-char overlapping text chunking, Faiss IndexFlatIP nearest-neighbor search, and Groq-powered explainability briefs with zero demographic variance.',
      },
      {
        id: 'prj-2',
        title: 'Async Distributed Job Worker Engine',
        tech: ['Python', 'Redis', 'Docker', 'PostgreSQL'],
        description:
          'Worked on background job scheduling with exponential backoff and helped with health probe dashboards.',
      },
      {
        id: 'prj-3',
        title: 'Campus Placement Analytics Portal',
        tech: ['React', 'Tailwind CSS', 'JavaScript', 'PostgreSQL'],
        description:
          'Built interactive student match tracking dashboards and responsive UI components with clean REST API integration.',
      },
      {
        id: 'prj-4',
        title: 'Real-Time Log Stream Aggregator',
        tech: ['Python', 'FastAPI', 'Redis', 'Docker'],
        description:
          'Streamed structured container telemetry logs via WebSockets with sub-40ms filtering.',
      },
    ],
  },
  {
    id: 'stu-2',
    name: 'Priya Nair',
    anonymizedId: 'CAND-3194',
    email: 'priya.nair@nitk.edu.in',
    role: 'STUDENT',
    branch: 'B.Tech Information Technology (2027)',
    cgpa: '8.94',
    resumeVerified: true,
    indexedInFaiss: true,
    lastLoginAt: '2026-12-05T09:30:00+05:30',
    createdAt: '2026-10-14T10:15:00+05:30',
    status: 'ACTIVE',
    redactedSummary:
      'Full-stack and distributed backend developer experienced in Go, TypeScript, React, Kubernetes, Kafka, and cloud-native observability.',
    verifiedSkills: [
      'Go',
      'TypeScript',
      'React',
      'PostgreSQL',
      'Docker',
      'Kubernetes',
      'Kafka',
      'Redis',
      'CI/CD',
      'System Design',
      'AWS',
    ],
    education: [
      {
        id: 'edu-2',
        degree: 'B.Tech in Information Technology',
        institution: 'NIT Karnataka (Redacted Campus)',
        period: '2023 – 2027',
        score: '8.94 / 10.0',
      },
    ],
    experiences: [
      {
        id: 'exp-2',
        role: 'Platform Infrastructure Intern',
        org: 'CloudScale Systems',
        duration: 'May 2026 – Aug 2026',
        highlights:
          'Built high-throughput Kafka event consumers in Go, deployed Kubernetes Helm charts on AWS EKS, and automated GitHub Actions CI/CD pipelines.',
      },
    ],
    projects: [
      {
        id: 'prj-3',
        title: 'Multi-Region API Rate Limiter',
        tech: ['Go', 'Redis', 'Kubernetes', 'Docker'],
        description:
          'Implemented token-bucket rate limiting across distributed Redis clusters sustaining 45k req/sec under p99 < 8ms.',
      },
    ],
  },
  {
    id: 'stu-3',
    name: 'Rohan Kulkarni',
    anonymizedId: 'CAND-7740',
    email: 'rohan.k@bits-pilani.ac.in',
    role: 'STUDENT',
    branch: 'B.E. Computer Science (2027)',
    cgpa: '8.76',
    resumeVerified: true,
    indexedInFaiss: true,
    lastLoginAt: '2026-12-04T21:10:00+05:30',
    createdAt: '2026-10-18T11:45:00+05:30',
    status: 'ACTIVE',
    redactedSummary:
      'Applied ML engineer specializing in NLP, PyTorch, Hugging Face Transformers, Faiss vector search, FastAPI, and Scikit-learn evaluation suites.',
    verifiedSkills: [
      'Python',
      'PyTorch',
      'Hugging Face',
      'Faiss',
      'LangChain',
      'spaCy',
      'NLTK',
      'Scikit-learn',
      'FastAPI',
      'PostgreSQL',
      'Docker',
    ],
    education: [
      {
        id: 'edu-3',
        degree: 'B.E. (Hons.) Computer Science',
        institution: 'BITS Pilani (Redacted Campus)',
        period: '2023 – 2027',
        score: '8.76 / 10.0',
      },
    ],
    experiences: [
      {
        id: 'exp-3',
        role: 'NLP Research Intern',
        org: 'LingoAI Labs',
        duration: 'May 2026 – Jul 2026',
        highlights:
          'Fine-tuned sentence-transformer models for domain retrieval, benchmarked Faiss IndexFlatIP recall, and built counterfactual fairness evaluation scripts.',
      },
    ],
    projects: [
      {
        id: 'prj-4',
        title: 'Zero-Hallucination RAG Citation Verifier',
        tech: ['Python', 'LangChain', 'PyTorch', 'Faiss', 'FastAPI'],
        description:
          'Combined dense retrieval with deterministic lexical cross-checks to verify grounded claims in enterprise policy documents.',
      },
    ],
  },
  {
    id: 'stu-4',
    name: 'Sneha Deshmukh',
    anonymizedId: 'CAND-6052',
    email: 'sneha.d@iiit.ac.in',
    role: 'STUDENT',
    branch: 'B.Tech CSE (2027)',
    cgpa: '9.05',
    resumeVerified: true,
    indexedInFaiss: true,
    lastLoginAt: '2026-12-05T08:40:00+05:30',
    createdAt: '2026-10-20T16:00:00+05:30',
    status: 'ACTIVE',
    redactedSummary:
      'Product-minded frontend & full-stack engineer focused on React, TypeScript, Tailwind CSS, GraphQL, Node.js, and accessible design systems.',
    verifiedSkills: [
      'React',
      'TypeScript',
      'Tailwind CSS',
      'JavaScript',
      'GraphQL',
      'PostgreSQL',
      'CI/CD',
      'Python',
    ],
    education: [
      {
        id: 'edu-4',
        degree: 'B.Tech Computer Science',
        institution: 'IIIT Hyderabad (Redacted Campus)',
        period: '2023 – 2027',
        score: '9.05 / 10.0',
      },
    ],
    experiences: [
      {
        id: 'exp-4',
        role: 'Frontend Engineering Intern',
        org: 'PixelCraft SaaS',
        duration: 'May 2026 – Jul 2026',
        highlights:
          'Architected accessible React + TypeScript Kanban workflows, GraphQL data caching, and Tailwind design tokens improving Lighthouse score to 99.',
      },
    ],
    projects: [
      {
        id: 'prj-5',
        title: 'Collaborative Design System & Telemetry UI',
        tech: ['React', 'TypeScript', 'Tailwind CSS', 'GraphQL'],
        description:
          'Shipped 35+ WCAG-AA compliant UI primitives with keyboard navigation and virtualized data tables.',
      },
    ],
  },
  {
    id: 'stu-5',
    name: 'Ishaan Verma',
    anonymizedId: 'CAND-9103',
    email: 'ishaan.verma@dtu.ac.in',
    role: 'STUDENT',
    branch: 'B.Tech Software Engineering (2027)',
    cgpa: '8.20',
    resumeVerified: false,
    indexedInFaiss: false,
    lastLoginAt: null,
    createdAt: '2026-11-28T13:10:00+05:30',
    status: 'DORMANT',
    redactedSummary: '',
    verifiedSkills: [],
    education: [],
    experiences: [],
    projects: [],
  },
  {
    id: 'stu-6',
    name: 'Tanya Mehta',
    anonymizedId: 'CAND-2287',
    email: 'tanya.mehta@vit.ac.in',
    role: 'STUDENT',
    branch: 'B.Tech Data Science (2027)',
    cgpa: '8.55',
    resumeVerified: false,
    indexedInFaiss: false,
    lastLoginAt: '2026-11-30T18:05:00+05:30',
    createdAt: '2026-11-29T09:40:00+05:30',
    status: 'PENDING_RESUME',
    redactedSummary: '',
    verifiedSkills: [],
    education: [],
    experiences: [],
    projects: [],
  },
];

export const INITIAL_RECRUITERS = [
  {
    id: 'rec-1',
    name: 'Ananya Krishnan',
    email: 'ananya.k@razorpay.com',
    role: 'RECRUITER',
    companyName: 'Razorpay',
    lastLoginAt: '2026-12-05T11:20:00+05:30',
    createdAt: '2026-10-05T10:00:00+05:30',
    status: 'ACTIVE',
  },
  {
    id: 'rec-2',
    name: 'Siddharth Menon',
    email: 'siddharth.m@atlassian.com',
    role: 'RECRUITER',
    companyName: 'Atlassian India',
    lastLoginAt: '2026-12-05T10:05:00+05:30',
    createdAt: '2026-10-08T12:30:00+05:30',
    status: 'ACTIVE',
  },
  {
    id: 'rec-3',
    name: 'Kavya Subramanian',
    email: 'kavya@credflow.ai',
    role: 'RECRUITER',
    companyName: 'CredFlow AI',
    lastLoginAt: '2026-12-04T19:45:00+05:30',
    createdAt: '2026-10-15T15:10:00+05:30',
    status: 'ACTIVE',
  },
  {
    id: 'rec-4',
    name: 'Devansh Kapoor',
    email: 'devansh@finstack.io',
    role: 'RECRUITER',
    companyName: 'FinStack Systems',
    lastLoginAt: null,
    createdAt: '2026-11-25T11:00:00+05:30',
    status: 'DORMANT',
  },
];

export const INITIAL_JOBS = [
  {
    id: 'jd-1',
    recruiterId: 'rec-1',
    companyName: 'Razorpay',
    jobRole: 'Backend & AI Platform Engineer',
    packageLpa: '22–26 LPA',
    location: 'Hybrid - Bangalore',
    workMode: 'Hybrid',
    city: 'Bangalore',
    isActive: true,
    createdAt: '2026-11-18T10:00:00+05:30',
    requiredSkills: [
      'Python',
      'FastAPI',
      'PostgreSQL',
      'Docker',
      'Redis',
      'Kafka',
      'System Design',
      'Kubernetes',
    ],
    niceToHaveSkills: ['Prometheus', 'gRPC', 'CI/CD'],
    minCgpa: 7.5,
    eligibleBranches: ['CSE', 'IT', 'ECE'],
    batch: '2027',
    maxBacklogs: 0,
    jdFullText:
      'Design and operate high-throughput payment risk and intelligent routing microservices using Python, FastAPI, PostgreSQL, Redis caching, and Kafka event streams. Containerize workloads with Docker and Kubernetes, enforcing strict SLA latency budgets and distributed system reliability.',
  },
  {
    id: 'jd-2',
    recruiterId: 'rec-3',
    companyName: 'CredFlow AI',
    jobRole: 'Applied NLP & LLM Systems Engineer',
    packageLpa: '18–22 LPA',
    location: 'On-site - Bangalore',
    workMode: 'On-site',
    city: 'Bangalore',
    isActive: true,
    createdAt: '2026-11-20T14:30:00+05:30',
    requiredSkills: [
      'Python',
      'FastAPI',
      'spaCy',
      'Scikit-learn',
      'Hugging Face',
      'Faiss',
      'LangChain',
      'PyTorch',
      'Docker',
    ],
    niceToHaveSkills: ['Groq', 'ONNX', 'Redis'],
    minCgpa: 8.0,
    eligibleBranches: ['CSE', 'IT', 'AI/ML'],
    batch: '2027',
    maxBacklogs: 0,
    jdFullText:
      'Build deterministic NLP extraction pipelines (spaCy, Scikit-learn TF-IDF), dense semantic retrieval systems using Hugging Face embeddings and Faiss IndexFlatIP, and ultra-low-latency LangChain + Groq agent workflows with strict PII redaction and counterfactual fairness audits.',
  },
  {
    id: 'jd-3',
    recruiterId: 'rec-2',
    companyName: 'Atlassian India',
    jobRole: 'Full-Stack Software Engineer (SDE-1)',
    packageLpa: '24–28 LPA',
    location: 'Hybrid - Bangalore',
    workMode: 'Hybrid',
    city: 'Bangalore',
    isActive: true,
    createdAt: '2026-11-22T09:15:00+05:30',
    requiredSkills: [
      'React',
      'TypeScript',
      'Tailwind CSS',
      'GraphQL',
      'PostgreSQL',
      'Docker',
      'CI/CD',
      'AWS',
    ],
    niceToHaveSkills: ['Next.js', 'Playwright', 'Redis'],
    minCgpa: 7.5,
    eligibleBranches: ['CSE', 'IT', 'ECE'],
    batch: '2027',
    maxBacklogs: 0,
    jdFullText:
      'Craft responsive, accessible collaboration workspaces in React, TypeScript, and Tailwind CSS paired with GraphQL APIs and PostgreSQL storage. Own automated CI/CD pipelines, containerized deployments in Docker, and cloud resilience on AWS.',
  },
  {
    id: 'jd-4',
    recruiterId: 'rec-2',
    companyName: 'Atlassian India',
    jobRole: 'Cloud Infrastructure & SRE Intern',
    packageLpa: '95,000 / mo Stipend',
    location: 'Remote - India',
    workMode: 'Remote',
    city: 'India',
    isActive: true,
    createdAt: '2026-11-24T16:45:00+05:30',
    requiredSkills: [
      'Go',
      'Docker',
      'Kubernetes',
      'Terraform',
      'AWS',
      'CI/CD',
      'System Design',
    ],
    niceToHaveSkills: ['Helm', 'Prometheus', 'Linux'],
    minCgpa: 9.3,
    eligibleBranches: ['CSE', 'IT'],
    batch: '2027',
    maxBacklogs: 0,
    jdFullText:
      'Automate multi-cluster Kubernetes orchestration, Infrastructure-as-Code modules with Terraform on AWS, Go observability exporters, and zero-downtime CI/CD release pipelines.',
  },
  {
    id: 'jd-5',
    recruiterId: 'rec-1',
    companyName: 'Razorpay',
    jobRole: 'Frontend Product Engineer',
    packageLpa: '16–20 LPA',
    location: 'Hybrid - Pune',
    workMode: 'Hybrid',
    city: 'Pune',
    isActive: true,
    createdAt: '2026-11-27T11:20:00+05:30',
    requiredSkills: [
      'React',
      'TypeScript',
      'Tailwind CSS',
      'JavaScript',
      'GraphQL',
      'CI/CD',
    ],
    niceToHaveSkills: ['Storybook', 'Vitest', 'Docker'],
    minCgpa: 7.0,
    eligibleBranches: ['CSE', 'IT', 'ECE', 'EEE'],
    batch: '2027',
    maxBacklogs: 0,
    jdFullText:
      'Deliver merchant analytics dashboards with sub-second interactions using React, TypeScript, Tailwind CSS, and GraphQL. Maintain rigorous component testing and CI/CD quality gates.',
  },
];

export function buildDefaultTimeline(stage = 'Wishlist') {
  const isApplied = stage !== 'Wishlist';
  const isInterview = stage === 'Interview' || stage === 'Offer';
  const isOffer = stage === 'Offer';
  return [
    { id: 'st-1', label: 'Application Submitted', done: isApplied, date: isApplied ? '2026-12-05' : null },
    { id: 'st-2', label: 'Online Assessment', done: isInterview || isOffer, date: isInterview || isOffer ? '2026-12-06' : null },
    { id: 'st-3', label: 'Round 1 — Technical', done: isOffer, date: isOffer ? '2026-12-07' : null },
    { id: 'st-4', label: 'Round 2 — System Design', done: isOffer, date: isOffer ? '2026-12-08' : null },
    { id: 'st-5', label: 'HR / Final Round', done: isOffer, date: isOffer ? '2026-12-09' : null },
  ];
}

export const INITIAL_APPLICATIONS = [
  {
    id: 'app-1',
    studentId: 'stu-1',
    jdId: 'jd-2',
    stage: 'Interview',
    appliedDate: '2026-11-25',
    updatedAt: '2026-12-03',
    notes: 'Recruiter confirmed technical round focuses on Faiss IndexFlatIP chunking & PII redaction.',
    timeline: [
      { id: 'st-1', label: 'Application Submitted', done: true, date: '2026-11-25' },
      { id: 'st-2', label: 'Online Assessment', done: true, date: '2026-11-28' },
      { id: 'st-3', label: 'Round 1 — Technical', done: true, date: '2026-12-02' },
      { id: 'st-4', label: 'Round 2 — System Design', done: false, date: null },
      { id: 'st-5', label: 'HR / Final Round', done: false, date: null },
    ],
    offerAccepted: false,
    interviews: [
      {
        id: 'int-1',
        round: 'Round 2 — System Design & Retrieval',
        scheduledAt: '2026-12-07T15:00',
        notes: 'Prepare 500-char overlap rationale and TF-IDF n-gram explainability examples.',
      },
    ],
  },
  {
    id: 'app-2',
    studentId: 'stu-1',
    jdId: 'jd-1',
    stage: 'Applied',
    appliedDate: '2026-11-29',
    updatedAt: '2026-12-01',
    notes: 'Brush up on Kafka consumer groups before OA.',
    timeline: [
      { id: 'st-1', label: 'Application Submitted', done: true, date: '2026-11-29' },
      { id: 'st-2', label: 'Online Assessment', done: false, date: null },
      { id: 'st-3', label: 'Round 1 — Technical', done: false, date: null },
      { id: 'st-4', label: 'Round 2 — System Design', done: false, date: null },
      { id: 'st-5', label: 'HR / Final Round', done: false, date: null },
    ],
    offerAccepted: false,
    interviews: [],
  },
  {
    id: 'app-3',
    studentId: 'stu-1',
    jdId: 'jd-3',
    stage: 'Wishlist',
    appliedDate: '2026-12-02',
    updatedAt: '2026-12-02',
    notes: 'Need to add TypeScript & GraphQL mini-project before applying.',
    timeline: [
      { id: 'st-1', label: 'Application Submitted', done: false, date: null },
      { id: 'st-2', label: 'Online Assessment', done: false, date: null },
      { id: 'st-3', label: 'Round 1 — Technical', done: false, date: null },
      { id: 'st-4', label: 'Round 2 — System Design', done: false, date: null },
      { id: 'st-5', label: 'HR / Final Round', done: false, date: null },
    ],
    offerAccepted: false,
    interviews: [],
  },
  {
    id: 'app-4',
    studentId: 'stu-1',
    jdId: 'jd-5',
    stage: 'Offer',
    appliedDate: '2026-11-15',
    updatedAt: '2026-12-04',
    notes: 'All rounds cleared — official offer letter received from Razorpay.',
    timeline: [
      { id: 'st-1', label: 'Application Submitted', done: true, date: '2026-11-15' },
      { id: 'st-2', label: 'Online Assessment', done: true, date: '2026-11-19' },
      { id: 'st-3', label: 'Round 1 — Technical', done: true, date: '2026-11-24' },
      { id: 'st-4', label: 'Round 2 — Frontend Architecture', done: true, date: '2026-11-29' },
      { id: 'st-5', label: 'HR / Final Round', done: true, date: '2026-12-02' },
    ],
    offerAccepted: false,
    feedback: 'Strong React architecture and UI polish; approved for final offer.',
    interviews: [
      {
        id: 'int-2',
        round: 'Final Hiring Manager Bar-Raiser',
        scheduledAt: '2026-12-02T11:30',
        notes: 'Completed — strong feedback on React architecture.',
      },
    ],
  },
  {
    id: 'app-5',
    studentId: 'stu-1',
    jdId: 'jd-4',
    stage: 'Rejected',
    appliedDate: '2026-11-12',
    updatedAt: '2026-11-28',
    notes: 'Applied early before adding Kubernetes & Terraform coursework.',
    feedback:
      'Strong Python backend fundamentals, but missing hands-on Go concurrency and Terraform Infrastructure-as-Code modules required for the SRE cohort. Re-apply after shipping a Terraform + Go exporter project.',
    timeline: [
      { id: 'st-1', label: 'Application Submitted', done: true, date: '2026-11-12' },
      { id: 'st-2', label: 'Online Assessment', done: true, date: '2026-11-18' },
      { id: 'st-3', label: 'Round 1 — Technical', done: false, date: null },
      { id: 'st-4', label: 'Round 2 — System Design', done: false, date: null },
      { id: 'st-5', label: 'HR / Final Round', done: false, date: null },
    ],
    offerAccepted: false,
    interviews: [],
  },
];

export const SAMPLE_RESUME_PRESETS = [
  {
    id: 'preset-ml',
    label: 'Aarav_Sharma_AI_Backend_Resume.pdf',
    size: '412 KB',
    rawText: `Aarav Sharma
aarav.sharma@iitb.ac.in | +91 98201 44512 | Bangalore, India | https://github.com/aarav-dev
Summary: Final-year CS undergraduate passionate about scalable FastAPI backends, NLP pipelines, vector search, and React interfaces. He built low-latency ML microservices during his summer internship.
Education: B.Tech in Computer Science, IIT Bombay (2023–2027) — CGPA 9.12/10
Experience:
- Backend & AI Intern at FinPulse Technologies (May 2026 – Jul 2026): Engineered FastAPI microservices with PostgreSQL, spaCy NER redaction, and Scikit-learn TF-IDF ranking cutting screening latency by 62%.
Projects:
- Semantic Resume Screener: Built hybrid search using Hugging Face embeddings, Faiss IndexFlatIP, LangChain + Groq, and React + Tailwind CSS dashboard.
- Distributed Task Queue: Implemented Python + Redis async worker pool with Docker Compose observability.`,
    skills: [
      'Python', 'FastAPI', 'React', 'PostgreSQL', 'spaCy', 'Scikit-learn',
      'Hugging Face', 'Faiss', 'LangChain', 'Tailwind CSS', 'Docker', 'Redis',
    ],
    education: [
      {
        id: 'edu-1',
        degree: 'B.Tech in Computer Science & Engineering',
        institution: 'Indian Institute of Technology (Redacted Campus)',
        period: '2023 – 2027',
        score: '9.12 / 10.0',
      },
    ],
    experiences: [
      {
        id: 'exp-1',
        role: 'Backend & AI Engineering Intern',
        org: 'FinPulse Technologies',
        duration: 'May 2026 – Jul 2026',
        highlights:
          'Engineered FastAPI REST services backed by PostgreSQL, spaCy NER PII redaction, and Scikit-learn TF-IDF ranking pipelines, reducing manual triage latency by 62%.',
      },
    ],
    projects: [
      {
        id: 'prj-1',
        title: 'Hybrid Semantic Search & AI Copilot Platform',
        tech: ['Python', 'FastAPI', 'Hugging Face', 'Faiss', 'LangChain', 'React'],
        description:
          'Designed 500-char overlapping text chunking, Faiss IndexFlatIP nearest-neighbor search, and Groq-powered explainability briefs with zero demographic variance.',
      },
      {
        id: 'prj-2',
        title: 'Async Distributed Job Worker Engine',
        tech: ['Python', 'Redis', 'Docker', 'PostgreSQL'],
        description:
          'Worked on background job scheduling with exponential backoff and helped with health probe dashboards.',
      },
      {
        id: 'prj-3',
        title: 'Campus Placement Analytics Portal',
        tech: ['React', 'Tailwind CSS', 'JavaScript', 'PostgreSQL'],
        description:
          'Built interactive student match tracking dashboards and responsive UI components with clean REST API integration.',
      },
      {
        id: 'prj-4',
        title: 'Real-Time Log Stream Aggregator',
        tech: ['Python', 'FastAPI', 'Redis', 'Docker'],
        description:
          'Streamed structured container telemetry logs via WebSockets with sub-40ms filtering.',
      },
    ],
  },
  {
    id: 'preset-fullstack',
    label: 'Aarav_FullStack_Cloud_Profile.pdf',
    size: '386 KB',
    rawText: `Aarav Sharma
aarav.sharma@iitb.ac.in | +91 98201 44512 | Mumbai, India | https://linkedin.com/in/aarav-sharma
Summary: Full-stack cloud engineer building accessible React + TypeScript applications, GraphQL APIs, Kubernetes deployments, and CI/CD automation.
Education: B.Tech in Computer Science, IIT Bombay (2023–2027) — CGPA 9.12/10
Experience:
- Cloud Product Intern at NovaStack (May 2026 – Jul 2026): Shipped React + TypeScript dashboards, GraphQL federation layer, and AWS ECS CI/CD pipelines.
Projects:
- Cloud-Native Telemetry Console: Built multi-tenant observability UI with React, Tailwind CSS, GraphQL, PostgreSQL, Docker, and Kubernetes.`,
    skills: [
      'React', 'TypeScript', 'Tailwind CSS', 'GraphQL', 'PostgreSQL',
      'Docker', 'Kubernetes', 'AWS', 'CI/CD', 'Python', 'FastAPI',
    ],
    education: [
      {
        id: 'edu-fs-1',
        degree: 'B.Tech in Computer Science & Engineering',
        institution: 'Indian Institute of Technology (Redacted Campus)',
        period: '2023 – 2027',
        score: '9.12 / 10.0',
      },
    ],
    experiences: [
      {
        id: 'exp-fs-1',
        role: 'Cloud Product Engineering Intern',
        org: 'NovaStack',
        duration: 'May 2026 – Jul 2026',
        highlights:
          'Shipped accessible React + TypeScript enterprise views, GraphQL schema federation, and GitHub Actions CI/CD pipelines to AWS.',
      },
    ],
    projects: [
      {
        id: 'prj-fs-1',
        title: 'Cloud-Native Telemetry Console',
        tech: ['React', 'TypeScript', 'Tailwind CSS', 'GraphQL', 'Docker', 'Kubernetes'],
        description:
          'Created live Kubernetes pod health dashboards with sub-second GraphQL subscriptions and PostgreSQL time-series rollups.',
      },
    ],
  },
];
