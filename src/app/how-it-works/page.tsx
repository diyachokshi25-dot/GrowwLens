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
              
            <div className={styles.flowCue} aria-hidden="true">
              <span>REVIEW INPUT</span>
              <span className={styles.flowTrack}>
                <span className={styles.flowSignal} />
              </span>
              <span>EMAIL SENT BY REVIEWER</span>
            </div>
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
