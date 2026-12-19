"use client";

import { LegalPage, Bullets, Callout } from "./LegalPage";

/**
 * Editorial Policy — E-E-A-T trust page (SEOmator audit Dec 2026 flagged the
 * missing editorial-policy link). Every statement here describes how this
 * site's content is ACTUALLY produced: owner-reviewed, real data only, no
 * fabricated ratings or distances. Nothing on this page is a template claim.
 */
export function EditorialPolicyPage() {
  return (
    <LegalPage
      title="Editorial Policy"
      subtitle="How the content on rkresidencyvrindavan.in is written, reviewed and kept accurate — who is responsible for it and how to reach us about it."
      accent="teal"
      path="/editorial-policy"
      effectiveDate="December 2026"
      intro={
        <>
          <p>
            Everything published on this website — room descriptions, distances,
            the Braj Journal stories, FAQs and offer terms — is written and
            approved by the <strong className="text-teal">RK Residency team in
            Vrindavan</strong> (Kailash Nagar). There is no third-party content
            team, no AI-generated reviews and no syndicated articles. The site
            is the hotel's own voice, and the hotel's owner is responsible for
            its accuracy.
          </p>
          <Callout variant="note">
            <strong>Our one hard rule:</strong> nothing is published that we
            cannot verify. Ratings, review counts, distances and prices come
            only from real, checkable sources.
          </Callout>
        </>
      }
      sections={[
        {
          id: "who-writes",
          number: "1",
          title: "Who Writes and Reviews the Content",
          body: (
            <>
              <p>
                Content is drafted by the RK Residency team and reviewed by the
                owner before publishing. The author of every Braj Journal
                article and every policy page is RK Residency itself — we sign
                content as the hotel, because the hotel is accountable for it.
              </p>
              <Bullets
                items={[
                  "Author of record: RK Residency, Kailash Nagar, Vrindavan.",
                  "Final review: the owner, before anything goes live.",
                  "Contact for content questions: the phone number and email on our Contact page.",
                ]}
              />
            </>
          ),
        },
        {
          id: "real-data-only",
          number: "2",
          title: "Real Data Only — No Invented Figures",
          body: (
            <>
              <p>
                We publish only verifiable numbers. That means:
              </p>
              <Bullets
                items={[
                  "Ratings and review counts come from our live Google Business Profile (currently 4.8 / 974 reviews) — never from invented totals.",
                  "Distances and walking/driving times to temples and ghats are measured on Google Maps and re-checked when roads change.",
                  "Room counts, rates and inclusions reflect the hotel's actual inventory and tariff.",
                  "Guest reviews shown on this site are real Google reviews or verified direct-stay reviews curated in our admin panel — demo or fabricated reviews are never displayed.",
                ]}
              />
            </>
          ),
        },
        {
          id: "updates",
          number: "3",
          title: "Keeping Content Current",
          body: (
            <p>
              Offers, festival guides and FAQs are reviewed before every season,
              and instantly whenever a policy, tariff or route changes. Articles
              in the Braj Journal show their publication date, and material
              updates to a page are made as soon as we learn the old text is
              outdated — prices and dates are corrected rather than left
              stale for the sake of an old publication date.
            </p>
          ),
        },
        {
          id: "sourcing",
          number: "4",
          title: "Sources We Rely On",
          body: (
            <p>
              Practical facts (temple timings, festival dates, travel times)
              are cross-checked against official temple communications, the
              Government of India's festival calendars and our own on-ground
              experience in Vrindavan. Where we link outward — for example to
              the Google Business Profile or a temple's own site — those links
              point to primary sources, not to paid placements.
            </p>
          ),
        },
        {
          id: "corrections",
          number: "5",
          title: "Corrections and Feedback",
          body: (
            <p>
              If anything on this site looks wrong — a distance, a rate, a
              policy wording — tell us and we will verify and correct it.
              Reach the team by phone, WhatsApp or email using the details on
              our <a href="/contact" className="text-teal underline">Contact page</a>.
              Genuine corrections are made within a day or two of being
              confirmed; we do not silently edit review content or dates.
            </p>
          ),
        },
        {
          id: "reviews-integrity",
          number: "6",
          title: "Review Integrity",
          body: (
            <p>
              We never offer discounts, gifts or payments in exchange for
              reviews, and we never remove a genuine negative review. Guests
              are welcome to review us publicly on Google — that is where our
              aggregate rating comes from — and every review we choose to
              display on this site keeps its original rating and wording.
            </p>
          ),
        },
      ]}
    />
  );
}
