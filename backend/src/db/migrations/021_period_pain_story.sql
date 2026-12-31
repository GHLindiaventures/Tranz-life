-- Version 21: the period pain self-care story rewritten: why periods hurt, what helps, when to see a doctor (the longer
-- cramps story already covers the remedies). Same address. Left alone if it was edited on the admin panel's Stories page.
UPDATE stories
SET title = $tl$Why Do Periods Hurt? Causes, Relief and Warning Signs$tl$,
    excerpt = $tl$Why do periods hurt? Learn what causes cramps, what pain is common, what can help at home, and the signs that mean you should see a gynaecologist.$tl$,
    minutes = 4, updated_at = now(),
    body = replace($tl$Some months you barely notice your period. Other months you are curled up with a hot water bag, wondering if this much pain is normal.

> **The short answer:** your womb is a muscle, and it tightens to push out its lining. Mild to moderate cramps in the first few days are common. Pain that stops your normal day is not something to just put up with.

## What causes period pain?

Your body makes natural chemicals called prostaglandins. They tell the womb to tighten. Higher levels are linked with stronger cramps.

The pain is usually in the lower belly, but it can spread to your back and thighs.

## The two types of period pain

| | Common period pain | Pain from another condition |
| Cause | The womb tightening, with no underlying problem | A condition such as endometriosis or fibroids |
| When it starts | Just before or as your period begins | Sometimes several days before |
| How long | Usually eases within 2 to 3 days | May last through the whole period |
| Over time | Similar most months | Often gets worse after years of easier periods |

This table is only a guide. Only a doctor can tell you the cause.

## Is my pain normal?

Ask yourself:

- Do I miss school, college or work because of it?
- Is it getting worse over the months?
- Do painkillers no longer help?
- Do I have pain at other times, such as during sex or when using the toilet?

If you said yes to any of these, book a visit with a gynaecologist.

## What can help at home

**Warmth.** Put a warm, not boiling, water bag on your lower belly over a cloth. Studies suggest heat may ease cramps about as well as common painkillers, though the evidence is still limited.

**Gentle movement.** Try a slow walk or [easy stretches](/stories/gentle-movement-period-days). Stop if it hurts.

**Pain relief medicine.** A doctor or pharmacist can suggest one that is safe for you. Check first if you are pregnant or have asthma, stomach ulcers or kidney problems.

**A calming massage.** Slow circles on the lower belly or back can feel comforting.

![Small bottles of massage oil](/assets/blogs/period-pain-self-care-1.webp)
^ A gentle massage with a diluted oil blend is a calming ritual.

For more ideas, read [8 natural ways to find relief from period cramps](/stories/period-cramps-natural-relief).

## Using a roll-on safely

A roll-on is an easy way to add massage to your routine. TranzLife CycleRelief has wintergreen, peppermint, ginger, lavender and eucalyptus oils in sesame oil. It is for comfort and self-care, not a treatment for a medical condition.

- Test a small patch of skin first.
- Use it only on unbroken skin, and wash your hands afterwards.
- **Do not put a hot water bag or heating pad over it.** Heat can cause burning.
- **Ask your doctor first** if you are pregnant or breastfeeding, allergic to aspirin, or take blood thinners. Wintergreen oil is related to aspirin.

=> Explore CycleRelief | /products/cyclerelief-roll-on

## When to see a doctor

See a gynaecologist if:

- Pain stops your daily activities
- Periods become more painful, heavier or irregular
- You bleed between periods
- You have pain during sex, or when you pass urine or stool

**Get medical help quickly** if the pain is severe or worse than usual and painkillers have not helped, or if you might be pregnant.

## What to tell your doctor

Note these for two or three cycles:

- The date your period starts and ends
- Which days hurt, and a score from 1 to 10
- How often you change your pad
- What you tried and whether it helped

## Common questions

Q: How many days does period pain last?
A: It usually eases within two or three days. Pain that lasts through your whole period should be checked.

Q: Why is the first day the worst?
A: Cramps often peak around the first day, when the chemicals that tighten the womb are high.

Q: Why are my periods suddenly more painful?
A: Stress or poor sleep can make pain feel worse, but a clear change can also have a medical cause. See a doctor.

Q: Can I use a hot water bag and a roll-on together?
A: Not on the same area at the same time. Heat over the oils can irritate or burn your skin.

~ This article is general information, not medical advice.$tl$, E'\r', '')
WHERE slug = 'period-pain-self-care' AND title = $tl$How to Relieve Period Pain at Home: A Gentle Guide$tl$
  AND md5(replace(body, E'\r', '')) = '83391f6ffdbaa66b14cf0a1cf188a8d3';
