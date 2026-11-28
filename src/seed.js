// Demo data for local development. Wipes the database and fills it with a
// realistic platform: 1 admin, 8 teachers, 30 students, 26 courses, live and
// recorded lessons, enrollments with progress, payments, assignments, notifications.
// Deterministic (seeded RNG) so every run produces the same data relative to "now".
const bcrypt = require("bcryptjs");
const { connectDB, mongoose } = require("./lib/db");
const logger = require("./lib/logger");

const User = require("./models/User");
const Course = require("./models/Course");
const Lesson = require("./models/Lesson");
const Enrollment = require("./models/Enrollment");
const LessonProgress = require("./models/LessonProgress");
const Notification = require("./models/Notification");
const AuditLog = require("./models/AuditLog");
const RefreshToken = require("./models/RefreshToken");
const ClassSchedule = require("./models/ClassSchedule");
const Assignment = require("./models/Assignment");
const Submission = require("./models/Submission");
const Note = require("./models/Note");
const Payment = require("./models/Payment");

const PASSWORD = "Password123!";

const IMG = (id) => `https://images.unsplash.com/photo-${id}?w=960&q=70&auto=format&fit=crop`;
// one photo per entry in COURSES, same order (Unsplash, free licence)
const COURSE_PHOTOS = [
  "1635372722656-389f87a941b7", "1464802686167-b939a6910659", "1498050108023-c5249f4df085", "1600132806608-231446b2e7af",
  "1666875753105-c63a6f3bdc86", "1517048676732-d65bc937f952", "1517971071642-34a2d3ecc9cd", "1532094349884-543bc11b234d",
  "1460925895917-afdab827c52f", "1603126857599-f6e157fa2fe6", "1526930382372-67bf22c0fce2", "1454117096348-e4abbeba002c",
  "1515879218367-8466d910aaa4", "1558494949-ef010cbdcc31", "1579621970795-87facc2f976d", "1683721003111-070bcc053d8b",
  "1561070791-2526d30994b5", "1505682634904-d7c8d95cdc50", "1636466497217-26a8cbeaf0aa", "1509228468518-180dd4864904",
  "1434030216411-0b793f4b4173", "1598488035139-bdbb2231ce04", "1510915361894-db8b60106cb1", "1614308460927-5024ba2e1dcb",
  "1529078155058-5d716f45d604", "1644088379091-d574269d422f",
];
const EXTRA_PHOTOS = ["1757466762489-52fea38071ad", "1571260899304-425eee4c7efc", "1505506874110-6a7a69069a08", "1579621970588-a35d0e7ab9b6"];
// Short public demo clips (CC0 / test footage) so the lesson player has something to play.
const CLIPS = [
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4",
  "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4",
  "https://test-videos.co.uk/vids/jellyfish/mp4/h264/720/Jellyfish_720_10s_1MB.mp4",
  "https://test-videos.co.uk/vids/sintel/mp4/h264/720/Sintel_720_10s_1MB.mp4",
];
const portrait = (g, n) => `https://randomuser.me/api/portraits/${g === "f" ? "women" : "men"}/${n}.jpg`;
const TEACHER_GENDER = ["f", "m", "f", "m", "m", "f", "f", "m"];
const STUDENT_GENDER = "mfmfmfmfmfmfmfmfffmfmffmfmfmfm".split("");


let seedState = 42;
function rand() {
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
function sample(arr, n) {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
  return out;
}

const now = new Date();
const DAY = 864e5;
const daysAgo = (d) => new Date(now.getTime() - d * DAY);
function at(dayOffset, hour, minute = 0) {
  const d = new Date(now.getTime() + dayOffset * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const TEACHERS = [
  { name: "Sarah Jenkins", email: "teacher@brainlaya.dev", headline: "Mathematics teacher, 12 years in classrooms", subjects: ["Calculus", "Algebra", "Physics"], location: "Bengaluru", languages: ["English", "Hindi"], sessionRate: 30, place: "Delhi Public School" },
  { name: "Marcus Lee", email: "marcus@brainlaya.dev", headline: "Product designer and ML engineer", subjects: ["UX design", "Machine learning"], location: "Singapore", languages: ["English"], sessionRate: 45, place: "Grab" },
  { name: "Dr. Amelia Vance", email: "amelia@brainlaya.dev", headline: "Chemist and statistics lecturer", subjects: ["Chemistry", "Statistics"], location: "London", languages: ["English"], sessionRate: 50, place: "Imperial College London" },
  { name: "Prof. Michael Chen", email: "mchen@brainlaya.dev", headline: "Professor of molecular biology", subjects: ["Biology", "Linear algebra"], location: "Toronto", languages: ["English", "Mandarin"], sessionRate: 55, place: "University of Toronto" },
  { name: "Arjun Patel", email: "arjun@brainlaya.dev", headline: "Backend engineer who teaches Python and cloud", subjects: ["Python", "AWS", "Finance"], location: "Pune", languages: ["English", "Hindi", "Gujarati"], sessionRate: 25, place: "Thoughtworks" },
  { name: "Lila Roberts", email: "lila@brainlaya.dev", headline: "Writer, marketer and Figma educator", subjects: ["Writing", "Marketing", "Figma"], location: "Austin", languages: ["English", "Spanish"], sessionRate: 35, place: "HubSpot" },
  { name: "Neha Sharma", email: "neha@brainlaya.dev", headline: "IIT alumna teaching JEE physics and maths", subjects: ["Physics", "JEE preparation"], location: "Kota", languages: ["English", "Hindi"], sessionRate: 20, place: "Allen Career Institute" },
  { name: "Rohan Iyer", email: "rohan@brainlaya.dev", headline: "Classical guitarist and music producer", subjects: ["Music theory", "Guitar"], location: "Chennai", languages: ["English", "Tamil"], sessionRate: 28, place: "KM Music Conservatory" },
];

const STUDENT_NAMES = [
  "Sam Student", "Priya Patel", "Aarav Mehta", "Ananya Gupta", "Vivaan Reddy", "Diya Nair", "Kabir Singh", "Ishita Rao",
  "Rahul Verma", "Meera Joshi", "Aditya Kulkarni", "Sneha Pillai", "Arjun Das", "Kavya Menon", "Rohit Bansal", "Tanvi Shah",
  "Emma Wilson", "Liam Carter", "Sofia Garcia", "Noah Kim", "Olivia Brown", "Lucas Martin", "Zara Khan", "Ethan Park",
  "Aisha Siddiqui", "Dev Malhotra", "Riya Chatterjee", "Yash Agarwal", "Nikita Bose", "Omar Farouk",
];

// teacher index, title, category, price, description, outcomes
const COURSES = [
  [0, "Advanced Calculus and Analytic Geometry", "Mathematics", 89, "Limits, derivatives, integrals and conic sections, worked through with exam-style problems every week.", ["Solve multivariable calculus problems", "Sketch and analyse conic sections", "Apply integration to real physics problems"]],
  [0, "Intro to Astrophysics", "Science", 49, "A beginner-friendly tour of stars, galaxies and the physics that governs them.", ["Explain how stars form and die", "Read a Hertzsprung–Russell diagram", "Estimate distances in space"]],
  [0, "Full-Stack Development Bootcamp", "Technology", 0, "From HTML basics to deploying a MERN application, one project at a time.", ["Build a REST API with Express", "Ship a React front end", "Deploy to the cloud"]],
  [1, "Modern UX and UI Design Principles", "Design", 79, "User-centred design from research to a portfolio-ready case study.", ["Run five user interviews", "Turn research into flows", "Present a case study"]],
  [1, "Machine Learning Foundations", "Technology", 119, "The core algorithms behind ML, implemented from scratch in Python before reaching for libraries.", ["Implement linear and logistic regression", "Evaluate models properly", "Train a small neural network"]],
  [1, "Startup Fundamentals", "Business", 99, "Validate an idea, build an MVP and pitch it with numbers that hold up.", ["Write a one-page business model", "Run a validation experiment", "Build a pitch deck"]],
  [1, "Content Strategy and Copywriting", "Marketing", 65, "Frameworks behind high-performing content, with weekly writing feedback.", ["Write headlines that get read", "Plan a content calendar", "Edit your own drafts"]],
  [2, "Chemistry for Curious Minds", "Science", 59, "Atoms to reactions with demonstrations you can repeat in a kitchen.", ["Balance chemical equations", "Predict reaction products", "Understand the periodic table"]],
  [2, "Statistics and Probability Crash Course", "Mathematics", 55, "Statistical thinking built on real datasets, from averages to hypothesis tests.", ["Choose the right test", "Read a confidence interval", "Spot misleading charts"]],
  [2, "Organic Chemistry for Class 12", "Science", 69, "Reaction mechanisms and named reactions for board exams and NEET.", ["Draw reaction mechanisms", "Memorise named reactions with logic", "Solve previous years' papers"]],
  [3, "Introduction to Molecular Biology", "Science", 75, "The building blocks of life through lab-driven lessons.", ["Explain DNA replication", "Read a gel electrophoresis result", "Describe gene expression"]],
  [3, "Linear Algebra Essentials", "Mathematics", 69, "Vectors, matrices and transformations explained visually for engineers.", ["Multiply and invert matrices", "Find eigenvalues", "Use linear algebra in ML"]],
  [4, "Python for Future Engineers", "Technology", 99, "Python fundamentals through small projects: a quiz game, a scraper and a budget tracker.", ["Write clean Python functions", "Work with files and APIs", "Test your own code"]],
  [4, "Cloud Computing with AWS", "Technology", 89, "Deploy, scale and secure applications on Amazon Web Services.", ["Launch EC2 and S3 resources", "Set up IAM safely", "Deploy a containerised app"]],
  [4, "Financial Literacy for Everyone", "Business", 0, "Budgeting, saving and investing explained in plain language.", ["Build a monthly budget", "Understand mutual funds and SIPs", "Read a payslip and tax slab"]],
  [5, "Digital Marketing Masterclass", "Marketing", 85, "SEO, paid ads, social media and email in one course with live campaign reviews.", ["Plan a paid campaign", "Do keyword research", "Measure what works"]],
  [5, "Figma for Beginners", "Design", 0, "From blank canvas to clickable prototype in Figma.", ["Use auto layout", "Build components", "Prototype a mobile app"]],
  [5, "Creative Writing Workshop", "Arts", 45, "Find your voice, build characters and finish the story you keep starting.", ["Write a complete short story", "Give and take feedback", "Edit with intent"]],
  [6, "JEE Physics: Mechanics", "Science", 79, "Kinematics, laws of motion and rotation for JEE Main and Advanced.", ["Solve JEE-level mechanics problems", "Draw free-body diagrams quickly", "Manage time in the exam"]],
  [6, "JEE Maths: Coordinate Geometry", "Mathematics", 79, "Straight lines, circles and conics with shortcuts that still make sense.", ["Solve coordinate geometry in under 2 minutes", "Avoid common traps", "Practise with past papers"]],
  [6, "Class 10 Science Board Prep", "Science", 39, "The full CBSE class 10 science syllabus with weekly tests.", ["Score well in board exams", "Write structured answers", "Revise efficiently"]],
  [7, "Music Theory for Producers", "Arts", 0, "Scales, chords and song structure for people who make beats.", ["Build chord progressions", "Write a melody that fits", "Arrange a full track"]],
  [7, "Acoustic Guitar from Zero", "Arts", 49, "Chords, strumming and your first five songs in eight weeks.", ["Play open chords cleanly", "Keep time with a metronome", "Play five songs end to end"]],
  [3, "Biology for NEET", "Science", 89, "Human physiology, genetics and ecology for NEET aspirants.", ["Cover the NEET biology syllabus", "Answer assertion–reason questions", "Take timed mock tests"]],
  [2, "Data Analysis with Excel", "Business", 49, "Pivot tables, lookups and charts for real office work.", ["Clean messy data", "Build pivot tables", "Make a dashboard in Excel"]],
  [4, "SQL for Analysts", "Technology", 59, "Query real databases with joins, window functions and CTEs.", ["Write multi-table joins", "Use window functions", "Answer business questions with SQL"]],
];

const LESSON_TOPICS = ["Welcome and course overview", "Core ideas", "Worked examples", "Common mistakes", "Practice session", "Going deeper", "Project walkthrough", "Review and next steps", "Exam strategy", "Q&A and wrap-up"];

const NOTIFY_STUDENT = [
  (c) => `New lesson added to "${c.title}"`,
  (c) => `Live class for "${c.title}" starts tomorrow`,
  (c) => `Recording uploaded for "${c.title}"`,
  (c) => `Your assignment in "${c.title}" was graded`,
];

async function seed() {
  await connectDB();
  await Promise.all(
    [User, Course, Lesson, Enrollment, LessonProgress, Notification, AuditLog, RefreshToken, ClassSchedule, Assignment, Submission, Note, Payment].map((m) =>
      m.deleteMany({})
    )
  );

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const admin = await User.create({ avatar: portrait("f", 68), name: "Ada Admin", email: "admin@brainlaya.dev", passwordHash, role: "admin", createdAt: daysAgo(200) });

  const teachers = await User.insertMany(
    TEACHERS.map((t, i) => ({
      name: t.name,
      email: t.email,
      passwordHash,
      role: "teacher",
      avatar: portrait(TEACHER_GENDER[i], 20 + i * 7),
      headline: t.headline,
      bio: `${t.name.split(" ").slice(-2).join(" ")} has taught ${t.subjects.join(", ").toLowerCase()} for years and runs small live classes so every student gets questions answered.`,
      subjects: t.subjects,
      languages: t.languages,
      location: t.location,
      sessionRate: t.sessionRate,
      availability: "Weekdays 5–9 pm, Saturday mornings",
      teachingExperience: [{ title: "Teacher", place: t.place, period: `${2014 + i} – present`, description: `Teaches ${t.subjects[0].toLowerCase()} to groups and one-on-one.` }],
      createdAt: daysAgo(180 - i * 5),
    }))
  );

  const students = await User.insertMany(
    STUDENT_NAMES.map((name, i) => ({
      name,
      email: i === 0 ? "student@brainlaya.dev" : i === 1 ? "priya@brainlaya.dev" : `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
      passwordHash,
      role: "student",
      avatar: portrait(STUDENT_GENDER[i], 3 + i * 3),
      status: i === 27 ? "suspended" : "active",
      createdAt: daysAgo(150 - i * 4),
    }))
  );

  const courses = await Course.insertMany(
    COURSES.map(([ti, title, category, price, description, outcomes], i) => ({
      title,
      description,
      category,
      price,
      outcomes,
      requirements: ["A laptop or phone with a stable connection", "A notebook for practice"],
      thumbnail: IMG(COURSE_PHOTOS[i]),
      teacherId: teachers[ti]._id,
      status: "approved",
      publishedAt: daysAgo(120 - i * 3),
      views: int(300, 6000),
      createdAt: daysAgo(130 - i * 3),
    }))
  );

  const extra = await Course.insertMany(
    [
    { title: "Advanced Machine Learning Research", description: "Transformers, diffusion models and how to read research papers.", category: "Technology", price: 149, teacherId: teachers[1]._id, status: "pending_approval" },
    { title: "Spoken English for Interviews", description: "Practice answering interview questions clearly and confidently.", category: "Other", price: 29, teacherId: teachers[5]._id, status: "pending_approval" },
    { title: "Quantum Computing Intro", description: "Qubits, superposition and quantum gates from first principles.", category: "Science", price: 99, teacherId: teachers[3]._id, status: "draft" },
    { title: "Get Rich with Crypto", description: "Trading tips.", category: "Business", price: 199, teacherId: teachers[4]._id, status: "rejected", rejectionReason: "Promises returns and has no syllabus. Add lesson outlines and remove income claims." },
    ].map((c, i) => ({ ...c, thumbnail: IMG(EXTRA_PHOTOS[i]) }))
  );

  // Lessons: past ones carry recordings, the next two in each course are live.
  const lessonsByCourse = {};
  const lessonDocs = [];
  courses.forEach((c, ci) => {
    const count = int(6, 10);
    const liveFrom = int(2, count - 2);
    for (let i = 0; i < count; i++) {
      const offset = (i - liveFrom) * 7 + (ci % 7) - 3; // spread across days
      const scheduled = i >= liveFrom - 2 && i <= liveFrom + 1 ? at(offset, 16 + (ci % 5), ci % 2 ? 30 : 0) : null;
      lessonDocs.push({
        courseId: c._id,
        title: `${LESSON_TOPICS[i % LESSON_TOPICS.length]}`,
        content: `Notes for "${LESSON_TOPICS[i % LESSON_TOPICS.length].toLowerCase()}" in ${c.title}. Read through before the class and bring one question.`,
        videoLink: i < liveFrom ? CLIPS[(ci + i) % CLIPS.length] : null,
        order: i,
        scheduledAt: scheduled,
        meetingLink: scheduled && scheduled > now ? "https://meet.google.com/abc-defg-hij" : null,
        recordingLink: scheduled && scheduled < now ? CLIPS[(ci + i + 2) % CLIPS.length] : null,
      });
    }
  });
  const lessons = await Lesson.insertMany(lessonDocs);
  lessons.forEach((l) => (lessonsByCourse[l.courseId] ||= []).push(l));

  // Enrollments, progress and payments.
  const enrollments = [];
  const progress = [];
  const payments = [];
  const enrolledByStudent = {};
  students.forEach((s, si) => {
    const n = si < 2 ? 6 : int(2, 6);
    const picked = sample(courses, n);
    enrolledByStudent[s._id] = picked;
    picked.forEach((c, k) => {
      const enrolledAt = daysAgo(int(3, 110));
      const dropped = si > 2 && rand() < 0.07;
      enrollments.push({ studentId: s._id, courseId: c._id, status: dropped ? "dropped" : "enrolled", enrolledAt });
      if (c.price > 0) {
        payments.push({
          studentId: s._id,
          courseId: c._id,
          amount: c.price,
          method: pick(["card", "card", "upi", "netbanking"]),
          reference: `BL-${(1000000 + si * 97 + k * 13).toString(16).toUpperCase()}`,
          createdAt: enrolledAt,
          updatedAt: enrolledAt,
        });
      }
      const ls = lessonsByCourse[c._id];
      // first student gets a deliberate mix: one finished, one untouched, rest in progress
      const ratio = si === 0 ? [1, 0, 0.6, 0.3, 0.8, 0.15][k] : rand();
      const done = Math.round(ls.length * ratio);
      ls.slice(0, done).forEach((l, li) =>
        progress.push({ studentId: s._id, lessonId: l._id, courseId: c._id, completedAt: new Date(enrolledAt.getTime() + (li + 1) * 2 * DAY) })
      );
    });
  });
  await Enrollment.insertMany(enrollments);
  await LessonProgress.insertMany(progress);
  await Payment.insertMany(payments);

  // Saved ("interested") courses.
  await Promise.all(
    students.map((s) => {
      const enrolledIds = new Set(enrolledByStudent[s._id].map((c) => String(c._id)));
      const saved = sample(courses.filter((c) => !enrolledIds.has(String(c._id))), int(2, 4));
      return User.updateOne({ _id: s._id }, { savedCourses: saved.map((c) => c._id) });
    })
  );

  // Assignments and submissions.
  const assignments = await Assignment.insertMany(
    courses.flatMap((c, ci) => [
      { courseId: c._id, title: "Problem set 1", description: "Work through the questions from the first three lessons. Show your steps.", dueDate: daysAgo(10 - (ci % 5)), maxScore: 100, createdBy: c.teacherId },
      { courseId: c._id, title: "Mini project", description: "Apply what you learned to a small project of your choice and write a short reflection.", dueDate: at(4 + (ci % 9), 23, 59), maxScore: 50, createdBy: c.teacherId },
    ])
  );
  const submissions = [];
  assignments.forEach((a, ai) => {
    const isPast = a.dueDate < now;
    enrollments
      .filter((e) => String(e.courseId) === String(a.courseId) && e.status === "enrolled")
      .forEach((e, ei) => {
        if (rand() < (isPast ? 0.8 : 0.3)) {
          const graded = isPast && rand() < 0.75;
          const teacherId = courses.find((c) => String(c._id) === String(a.courseId)).teacherId;
          submissions.push({
            assignmentId: a._id,
            studentId: e.studentId,
            body: "My answers are attached in the notes below. I struggled with the last question but tried two approaches.",
            score: graded ? int(Math.round(a.maxScore * 0.55), a.maxScore) : null,
            feedback: graded ? pick(["Clear working, well done.", "Good attempt. Check your units in Q3.", "Strong answers. Try the bonus question next time."]) : "",
            gradedAt: graded ? daysAgo(int(1, 6)) : null,
            gradedBy: graded ? teacherId : null,
          });
        }
      });
  });
  await Submission.insertMany(submissions);

  // Weekly class slots for each teacher.
  const COLORS = ["#2449b8", "#c2410c", "#047857", "#7c3aed", "#b45309", "#be185d"];
  await ClassSchedule.insertMany(
    courses.slice(0, 18).map((c, i) => ({
      courseId: c._id,
      teacherId: c.teacherId,
      title: c.title,
      dayOfWeek: (i % 6) + 1,
      startTime: `${String(15 + (i % 5)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
      endTime: `${String(16 + (i % 5)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
      color: COLORS[i % COLORS.length],
    }))
  );

  // Notifications.
  const notes = [];
  students.forEach((s) => {
    enrolledByStudent[s._id].forEach((c, k) => {
      notes.push({ userId: s._id, type: "course_update", message: NOTIFY_STUDENT[k % NOTIFY_STUDENT.length](c), relatedCourseId: c._id, read: k > 1, createdAt: daysAgo(k * 1.3 + 0.1) });
    });
  });
  enrollments.slice(-60).forEach((e, i) => {
    const c = courses.find((x) => String(x._id) === String(e.courseId));
    const s = students.find((x) => String(x._id) === String(e.studentId));
    notes.push({ userId: c.teacherId, type: "new_enrollment", message: `${s.name} enrolled in "${c.title}"`, relatedCourseId: c._id, read: i < 40, createdAt: e.enrolledAt });
  });
  notes.push(
    { userId: admin._id, type: "course_submitted", message: `${teachers[1].name} submitted "${extra[0].title}" for approval`, relatedCourseId: extra[0]._id, createdAt: daysAgo(1) },
    { userId: admin._id, type: "course_submitted", message: `${teachers[5].name} submitted "${extra[1].title}" for approval`, relatedCourseId: extra[1]._id, createdAt: daysAgo(0.2) }
  );
  await Notification.insertMany(notes);

  // Admin history.
  await AuditLog.insertMany([
    ...courses.slice(0, 8).map((c, i) => ({ actorId: admin._id, action: "course.approve", targetType: "Course", targetId: c._id, meta: { title: c.title }, timestamp: daysAgo(30 - i * 3) })),
    { actorId: admin._id, action: "course.reject", targetType: "Course", targetId: extra[3]._id, meta: { title: extra[3].title }, timestamp: daysAgo(2) },
    { actorId: admin._id, action: "user.suspend", targetType: "User", targetId: students[27]._id, meta: { name: students[27].name }, timestamp: daysAgo(4) },
    { actorId: admin._id, action: "user.create", targetType: "User", targetId: teachers[7]._id, meta: { name: teachers[7].name }, timestamp: daysAgo(6) },
  ]);

  logger.info(
    `Seed complete: ${teachers.length} teachers, ${students.length} students, ${courses.length + extra.length} courses, ${lessons.length} lessons, ${enrollments.length} enrollments, ${payments.length} payments, ${submissions.length} submissions`
  );
  logger.info(`Password for every account: ${PASSWORD}`);
  logger.info("  admin@brainlaya.dev / teacher@brainlaya.dev / student@brainlaya.dev");

  await mongoose.disconnect();
}

seed().catch((err) => {
  logger.error({ err }, "Seed failed");
  process.exit(1);
});
