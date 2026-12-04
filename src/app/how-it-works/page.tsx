import Image from "next/image";
import { WorkspaceShell } from "../workspace-shell";
import styles from "./how-it-works.module.css";

const stages = [
  {
    number: "01",
    kind: "ingestion",
    title: "Data Ingestion",
    subhead: "Customer reviews enter the system.",
    description: "Import customer feedback from Google Play and Apple App Store datasets.",
  },
  {
    number: "02",
    kind: "preparation",
    title: "Data Preparation",
    subhead: "Clean and structure.",
    description: "Organise review content and source information for analysis.",
  },
  {
    number: "03",
    kind: "classification",
    title: "Theme Classification",
    subhead: "Cluster customer feedback.",
    description: "Group reviews into meaningful themes and identify recurring patterns.",
  },
  {
    number: "04",
    kind: "insight",
    title: "Insight Extraction",
    subhead: "Discover what matters.",
    description: "Identify pain points, confusion, sentiment, and important product issues.",
  },
  {
    number: "05",
    kind: "drafting",
    title: "Communication Drafting",
    subhead: "Turn insights into communication.",
    description: "Prepare structured customer communication from the identified insights.",
  },
  {
    number: "06",
    kind: "approval",
    title: "Human Review & Approval",
    subhead: "AI prepares. Humans decide.",
    description:
      "A human verifies and approves the draft, then separately chooses whether to send it.",
  },
] as const;

type StageKind = (typeof stages)[number]["kind"];

function StageIcon({ kind }: { kind: StageKind }) {
  switch (kind) {
    case "ingestion":
      return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path d="M12 3.75v10.5m-4-4 4 4 4-4M4.5 15.75v3.5h15v-3.5" />
        </svg>
      );
    case "preparation":
      return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path d="m12 3.75 8 4.25-8 4.25-8-4.25 8-4.25Z" />
          <path d="m4 12 8 4.25L20 12M4 16l8 4.25L20 16" />
        </svg>
      );
    case "classification":
      return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="2.5" />
          <circle cx="5" cy="6" r="1.5" />
          <circle cx="19" cy="6" r="1.5" />
          <circle cx="5" cy="18" r="1.5" />
          <circle cx="19" cy="18" r="1.5" />
          <path d="m7 7.5 3.2 2.8m6.8-2.8-3.2 2.8M7 16.5l3.2-2.8m6.8 2.8-3.2-2.8" />
        </svg>
      );
    case "insight":
      return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path d="M5 19.25V12m7 7.25V5m7 14.25v-10" />
          <path d="M3.75 19.25h16.5" />
        </svg>
      );
    case "drafting":
      return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path d="M6 3.75h8l4 4v12.5H6z" />
          <path d="M14 3.75v4h4m-9 4h6m-6 3.5h6m-6 3.5h3" />
        </svg>
      );
    case "approval":
      return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8.25" />
          <path d="m8.25 12.25 2.5 2.5 5-5.25" />
        </svg>
      );
  }
}

function ReviewerIllustration() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 220 260">
      <ellipse cx="128" cy="242" rx="90" ry="8" fill="#4a426f" opacity=".13" />
      <path d="M111 140c5-13 18-21 36-21 19 0 35 13 41 33l8 45h-92l1-43c0-5 2-10 6-14Z" fill="#7169a9" />
      <path d="M133 108v20c0 8 7 13 15 13s15-5 15-13v-20" fill="#bd846e" />
      <ellipse cx="148" cy="96" rx="24" ry="29" fill="#c89076" />
      <path d="M123 95c-4-21 6-38 25-40 19-2 32 12 31 32-7-3-12-9-15-16-9 11-24 17-41 18Z" fill="#332b43" />
      <path d="M128 103c7 4 14 4 21 1 7-3 13-8 16-14 3 12 0 25-8 31-10 8-23 5-29-3Z" fill="#3b3047" />
      <path d="M133 94h10m12 0h10m-10 0h-2" fill="none" stroke="#403750" strokeLinecap="round" strokeWidth="2" />
      <path d="M143 100c2 2 4 2 6 0" fill="none" stroke="#704e4a" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M112 151c12-5 24-4 31 4l-24 24-23-9 5-12c2-3 6-6 11-7Z" fill="#7169a9" />
      <path d="m109 170 18 9-12 9c-4 3-9 2-12-1l-5-5Z" fill="#c89076" />
      <rect x="48" y="137" width="72" height="48" rx="5" fill="#332d4b" />
      <rect x="54" y="143" width="60" height="36" rx="2" fill="#d9d4f0" />
      <circle cx="84" cy="161" r="8" fill="#746bb1" opacity=".7" />
      <path d="m45 185 79-2 12 10H34Z" fill="#605888" />
      <path d="M145 163h51v29h-51z" fill="#fffdfa" stroke="#aaa4c5" strokeWidth="2" />
      <path d="M152 171h36m-36 6h32m-32 6h21" stroke="#b5afcb" strokeLinecap="round" strokeWidth="2" />
      <circle cx="185" cy="184" r="5" fill="#eaf5ee" />
      <path d="m182 184 2 2 4-5" fill="none" stroke="#3c8663" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
      <path d="M170 151c9 3 14 10 15 18" fill="none" stroke="#c89076" strokeLinecap="round" strokeWidth="8" />
      <path d="m184 172 6-8" fill="none" stroke="#51496f" strokeLinecap="round" strokeWidth="2" />
      <path d="M26 195h186v11H26z" fill="#fffdfa" stroke="#d4d0e4" strokeWidth="2" />
      <path d="M40 206v35m157-35v35" stroke="#c7c1d9" strokeLinecap="round" strokeWidth="5" />
      <path d="M79 51h117a10 10 0 0 1 10 10v10h-127l-12-10a10 10 0 0 1 12-10Z" fill="#fff" stroke="#76b985" strokeWidth="3" />
      <path d="m86 72 8 12 10-12" fill="#fff" stroke="#76b985" strokeLinejoin="round" strokeWidth="3" />
      <text x="94" y="67" fill="#32824d" fontFamily="Arial, sans-serif" fontSize="13" fontWeight="700">Approved</text>
      <path d="m178 61 5 5 10-12" fill="none" stroke="#32824d" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16">
      <path d="m3.25 8.25 3 3 6.5-6.5" />
    </svg>
  );
}

export default function HowItWorksPage() {
  return (
    <WorkspaceShell activePath="/how-it-works">
      <div className={styles.page}>
        <header className={styles.hero}>
          <span className={styles.eyebrow}>
            <span className={styles.eyebrowDot} />
            THE GROWWLENS WORKFLOW
          </span>
          <h1>From customer feedback to meaningful action.</h1>
          <p>
            GrowwLens transforms thousands of customer reviews into structured
            insights and actionable customer communication, with human
            oversight at every critical step.
          </p>
        </header>

        <figure className={styles.visual}>
          <div className={styles.visualFrame}>
            <div className={styles.visualHeader} aria-hidden="true">
              <span>THE WORKFLOW AT A GLANCE</span>
              <span>REVIEW TO HUMAN-APPROVED EMAIL</span>
            </div>
            <div className={styles.visualMedia}>
              <picture className={styles.visualPicture}>
                <source
                  media="(prefers-reduced-motion: reduce)"
                  srcSet="/how-it-works-workflow-poster.jpg"
                />
                <Image
                  alt="GrowwLens conveyor moving customer reviews through preparation, theme grouping, insight extraction, communication drafting, human approval, and a reviewer-sent email."
                  className={styles.visualImage}
                  src="/how-it-works-workflow.gif"
                  width={1374}
                  height={768}
                  sizes="(max-width: 700px) 100vw, 1060px"
                  unoptimized
                  fetchPriority="high"
                  loading="eager"
                />
              </picture>
              <div className={styles.visualEffects} aria-hidden="true">
                <div className={styles.visualBrand}>
                  <Image
                    alt=""
                    className={styles.visualBrandLogo}
                    src="/growwlens-logo.png"
                    width={2172}
                    height={724}
                    unoptimized
                    loading="eager"
                  />
                  <span className={styles.visualBrandTagline}>
                    Turn customer reviews into action, fast.
                  </span>
                </div>
                <span className={styles.inputLight} />
                <div className={styles.stageLights}>
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <span className={styles.reviewerScene}>
                  <ReviewerIllustration />
                </span>
                <span className={styles.outputLight}>
                  <span className={styles.outputSentLabel}>EMAIL SENT</span>
                </span>
                <span className={styles.beltLight} />
              </div>
            </div>
            <div className={styles.flowCue} aria-hidden="true">
              <span>REVIEW INPUT</span>
              <span className={styles.flowTrack}>
                <span className={styles.flowSignal} />
              </span>
              <span>EMAIL SENT BY REVIEWER</span>
            </div>
          </div>
          <figcaption className={styles.visualCaption}>
            Watch each station light in sequence. A human verifies and approves
            the draft, then explicitly sends the email.
          </figcaption>
        </figure>

        <section className={styles.workflow} aria-labelledby="workflow-title">
          <div className={styles.sectionHeading}>
            <span className={styles.sectionEyebrow}>FROM SIGNAL TO RESPONSE</span>
            <h2 id="workflow-title">Six deliberate steps. One human-led decision.</h2>
            <p>
              Each stage adds structure and context. Customer communication
              remains a draft until a person reviews and approves it.
            </p>
          </div>

          <ol className={styles.timeline}>
            {stages.map((stage) => (
              <li
                className={`${styles.stageStep} ${stage.kind === "approval" ? styles.humanStage : ""}`}
                key={stage.number}
              >
                <div className={styles.stageTopline}>
                  <span className={styles.stageNumber}>{stage.number}</span>
                  <span className={styles.stageIcon}>
                    <StageIcon kind={stage.kind} />
                  </span>
                </div>
                <h3>{stage.title}</h3>
                <strong className={styles.stageSubhead}>{stage.subhead}</strong>
                <p>{stage.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.approvalSection} aria-labelledby="approval-title">
          <div className={styles.approvalCopy}>
            <span className={styles.approvalEyebrow}>
              STAGE 06 · REQUIRED CHECKPOINT
            </span>
            <h2 id="approval-title">AI prepares. Humans decide.</h2>
            <p>
              A reviewer checks the generated message, edits it where needed,
              and explicitly approves the final wording. The AI never approves
              or sends customer communication on its own. After approval, the
              reviewer can separately choose Send email.
            </p>
            <div className={styles.reviewPrinciple}>
              <span className={styles.principleIcon}>
                <CheckIcon />
              </span>
              <span>
                <strong>A person owns the decision.</strong>
                <small>Approval and sending are separate actions.</small>
              </span>
            </div>
          </div>

          <article
            className={styles.reviewWindow}
            aria-label="Illustrative human review and approval interface"
          >
            <header className={styles.reviewWindowHeader}>
              <div>
                <span>GROWWLENS · DRAFT REVIEW</span>
                <strong>Customer response</strong>
              </div>
              <span className={styles.reviewStatus}>Review complete</span>
            </header>
            <div className={styles.reviewPaper}>
              <div className={styles.draftLabels}>
                <span className={styles.aiLabel}>AI-GENERATED DRAFT</span>
                <span>EDITABLE BEFORE APPROVAL</span>
              </div>
              <div className={styles.draftField}>
                <span>SUBJECT</span>
                <p>Thank you for sharing your feedback</p>
              </div>
              <div className={styles.draftField}>
                <span>MESSAGE</span>
                <p>
                  Thank you for taking the time to share your experience. Your
                  feedback helps us understand what is working and where we can
                  improve.
                </p>
              </div>
              <div className={styles.reviewControls} aria-hidden="true">
                <span className={styles.editControl}>Edit draft</span>
                <span className={styles.approveControl}>
                  <CheckIcon />
                  Approved
                </span>
                <span className={styles.sendControl}>
                  <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20">
                    <path d="m2.5 9 15-6.5-6.5 15-2-6.5L2.5 9Z" />
                    <path d="m9 11 8.5-8.5" />
                  </svg>
                  Send email
                </span>
              </div>
              <div className={styles.approvalStatus}>
                <span>APPROVAL STATUS</span>
                <strong>
                  <CheckIcon />
                  Approved by human reviewer
                </strong>
              </div>
            </div>
            <p className={styles.reviewFootnote}>
              Illustrative sent state. The reviewer approves, then separately chooses Send email.
            </p>
          </article>
        </section>

        <section className={styles.finalOutput} aria-labelledby="final-output-title">
          <div className={styles.finalIntro}>
            <span className={styles.sectionEyebrow}>FINAL OUTPUT · AFTER HUMAN APPROVAL</span>
            <h2 id="final-output-title">Approved by a person. Sent by choice.</h2>
            <p>
              After reviewing and approving the final wording, the reviewer can
              separately choose to send the email. Approval alone never sends it.
            </p>
          </div>
          <article className={styles.finalCard}>
            <header className={styles.finalCardHeader}>
              <div className={styles.finalMailIcon} aria-hidden="true">
                <svg focusable="false" viewBox="0 0 24 24">
                  <rect x="3.75" y="5.75" width="16.5" height="12.5" rx="2" />
                  <path d="m4.5 7 7.5 5.5L19.5 7" />
                </svg>
              </div>
              <div>
                <span>SENT CUSTOMER EMAIL</span>
                <strong>Sent by human reviewer</strong>
              </div>
              <span className={styles.finalApproval}>
                <CheckIcon />
                HUMAN APPROVED
              </span>
            </header>
            <div className={styles.finalSubject}>
              <span>SUBJECT</span>
              <p>Thank you for sharing your feedback</p>
            </div>
            <blockquote>
              Thank you for taking the time to share your experience. Your
              feedback helps us understand what is working and where we can
              improve.
            </blockquote>
            <footer className={styles.finalFooter}>
              <span className={styles.sentStatus}>EMAIL SENT</span>
              <p>The reviewer approved the draft, then explicitly chose Send email.</p>
            </footer>
          </article>
        </section>
      </div>
    </WorkspaceShell>
  );
}
