import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

const FAQ_ITEMS = [
  {
    id: 'what-is-evenity',
    question: 'What is Evenity?',
    answer:
      'Evenity is an entertainment discovery and ticket-reservation platform designed to combine event booking with immersive virtual venue exploration.',
  },
  {
    id: 'how-3d-works',
    question: 'How does the 3D seat experience work?',
    answer:
      'Supported venue configurations are rendered as interactive virtual environments. Customers can inspect seating positions and preview a simulated view toward the stage or screen before confirming their reservation.',
  },
  {
    id: 'specific-seats',
    question: 'Can I reserve specific seats?',
    answer:
      'Assigned-seating events allow customers to select available numbered seats from the auditorium map. General-admission events use quantity-based reservations.',
  },
  {
    id: 'recommended-seats',
    question: 'How are recommended seats selected?',
    answer:
      'Where supported, Evenity uses venue geometry, seat position, horizontal viewing alignment, riser clearance and available inventory to estimate suitable adjacent seating options.',
  },
  {
    id: 'cancel-booking',
    question: 'Can I cancel my booking?',
    answer:
      'Eligible confirmed reservations can be cancelled by the booking owner strictly before the scheduled event start time, returning those tickets to available inventory.',
  },
  {
    id: 'without-webgl',
    question: 'Can I use Evenity without a powerful graphics device?',
    answer:
      'Yes. The platform provides Classic 2D seat plans, keyboard-accessible forms and static reduced-motion presentations when advanced 3D rendering is unavailable or disabled.',
  },
  {
    id: 'organizer-venues',
    question: 'Can event organizers manage their venues?',
    answer:
      'Authorized administrators can manage supported event configurations, multi-showtime schedules, assigned-seating venue layouts and seat inventory through Command Centre.',
  },
] as const;

export function LandingFAQ() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]!.id);

  return (
    <section
      id="faq"
      className="ev-section ev-faq-section"
      aria-labelledby="ev-faq-heading"
    >
      <div className="ev-container ev-faq-layout">
        <header className="ev-section-header">
          <p className="ev-eyebrow">QUESTIONS &amp; ANSWERS</p>
          <h2 id="ev-faq-heading" className="ev-section-title">
            Frequently asked questions.
          </h2>
          <p className="ev-section-lead">
            Clear answers about how discovery, virtual venue inspection,
            reservations and cancellations work on Evenity.
          </p>
        </header>

        <div className="ev-faq-accordion">
          {FAQ_ITEMS.map((item) => {
            const expanded = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const triggerId = `faq-trigger-${item.id}`;
            return (
              <div
                key={item.id}
                className={
                  expanded ? 'ev-faq-item ev-faq-item-open' : 'ev-faq-item'
                }
              >
                <h3 className="ev-faq-question-heading">
                  <button
                    id={triggerId}
                    type="button"
                    className="ev-faq-trigger"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() =>
                      setOpenId((prev) => (prev === item.id ? null : item.id))
                    }
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      size={18}
                      className="ev-faq-chevron"
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={triggerId}
                  hidden={!expanded}
                  className="ev-faq-panel"
                >
                  <p>{item.answer}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
