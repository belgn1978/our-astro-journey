# Seestar S30 Plus hands-on: a week under Bortle 1 skies

**From a light-polluted garden in Stoke-on-Trent to the desert skies of Death Valley, without leaving home.**

*By Matt · Our Astro Journey · December 2026*

> **Review draft — not published on Our Astro Journey.**

![Processed Andromeda Galaxy mosaic captured with the Seestar S30 Plus](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-m31-andromeda-mosaic.webp)

*M31, the Andromeda Galaxy — a wide mosaic captured remotely at Death Valley Observatories and processed by Our Astro Journey.*

When I wrote my [first look at the Seestar S30 Plus](https://ourastrojourney.co.uk/reviews/entries/seestar-s30-plus-first-look.html), I was looking at what the new telescope promised. In December 2026 I finally had the chance to find out what it could actually do. Rather than having one delivered to my door, I rented time on an S30 Plus at Death Valley Observatories (DVO) in the United States, controlling it from home in Stoke-on-Trent.

My usual skies are around Bortle 6–7, with nearby lights, trees and a limited view of the sky. The idea of putting a 30 mm smart telescope under Bortle 1 skies was irresistible. I wanted to see how it handled everything from familiar bright targets to a notoriously faint supernova remnant, and how much I could get from the individual FITS files once I had them back on my laptop.

This is a follow-up based on my own imaging sessions, not a second specification-based first look. I paid for the remote rental myself ($40 for the booking); the telescope was provided and hosted by DVO, not loaned to me by ZWO. I operated it through the Seestar app and processed the images shown here. I did not physically handle the telescope, set up its mount or test its battery, portability or wide-angle camera.

## What makes the S30 Plus different?

The S30 Plus combines a small, fast telephoto telescope with a separate wide-angle camera. Its portrait-oriented main imaging sensor and relatively generous field make it particularly interesting for large nebulae and galaxy fields. For this rental I concentrated on the telephoto deep-sky camera in equatorial (EQ) mode.

| Feature | S30 Plus | Why it matters |
| :--- | :--- | :--- |
| Main objective | 30 mm, 160 mm focal length (f/5.3) | A wide field suited to extended deep-sky objects. |
| Main camera | SmartSens SC485SL, 2560 × 1440 pixels | The sensor used for the deep-sky images in this article. |
| Wide-angle camera | Separate Sony IMX586 camera | Not tested in this remote session. |
| Built-in filters | UV/IR-cut and dual-band LP filter | Broadband targets and emission nebulae benefit from different filter choices. |
| Imaging workflow | Automated live stacking, planning, mosaics and individual FITS export | An accessible first result, with the option to process the data independently. |

Manufacturer specifications: [Seestar S30 Plus product page](https://www.seestar.com/products/seestar-s30-plus-smart-telescope). These are published specifications, not measurements made during my rental.

## Operating a telescope thousands of miles away

One of the biggest differences with remote astronomy is that the telescope is ready at another location. I could choose an object, inspect the sky atlas, adjust its framing and watch the stack build from my phone. I could also use the planner rather than having to change targets manually in the middle of the night.

![Seestar sky atlas showing the IC 443 framing rectangle in EQ mode](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-app-framing-ic443-jellyfish.webp)

*Framing the Jellyfish Nebula in the sky atlas, with the S30 Plus telephoto camera in EQ mode.*

![Seestar Plan screen showing an active two-target observing plan](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-app-plan-ngc7000-ic443.webp)

*A real overnight plan: NGC 7000 first, followed by IC 443 as it became better placed.*

The plan screen was particularly useful. Its altitude curves helped me work out which targets would fit into the available hours. With the time difference between the UK and California, remote imaging was as much about organising sessions as choosing objects. A plan could spend the early part of the night on the North America Nebula before moving on to the Jellyfish Nebula.

I also had to pay attention to the LP filter indicator. The automatic filter setting is convenient, but during one session I wasn't immediately sure whether the selected filter was active. I learned to check the actual on/off indication in the live view and keep filtered and unfiltered captures separate. Under dark skies I wanted broadband data for galaxies and reflection nebulae, and the dual-band filter for emission nebulae. The LP filter is useful for isolating emission even when light pollution is not the main problem.

![Seestar advanced settings with Raw live-view format and Auto LP Filter enabled](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-app-advanced-settings.webp)

*Advanced settings during the rental, including the automatic LP filter option.*

![Live view of M45 with 58 minutes displayed and LP filter off](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-app-live-m45-pleiades.webp)

*M45 in the live view after 58 minutes, showing the filter off and blue reflection nebulosity already appearing.*

## The real test: the Spaghetti Nebula (SH2-240)

I deliberately picked something that would not be an easy win. Also known as Simeis 147, the Spaghetti Nebula is an extensive and remarkably faint supernova remnant. There is a wonderful network of thin emission filaments across the field, but getting them to stand out from the star field takes a great deal of integration time.

During the rental I collected data on this target across multiple sessions, including a long run with the LP filter engaged. Rather than judging it from one quick stack, I downloaded the individual frames and worked on the LP-filter dataset in Siril.

![Spaghetti Nebula live stack showing a faint red filament network with LP filter on and 4 hours 13 minutes displayed](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-app-live-sh2-240-spaghetti.webp)

*SH2-240 during capture. The app showed 4 hours 13 minutes of integration and the LP filter switched on. This is an intermediate live view, not the final total.*

| Filtered dataset | Result | Integration / note |
| :--- | :--- | :--- |
| Individual light frames | 715 × 60 seconds | 11 h 55 min of candidate integration |
| Frames retained in the final Siril stack | 632 × 60 seconds | 10 h 32 min of retained integration |
| Frames not retained | 83 | 1 h 23 min excluded |
| Retention | 88.4% | Calculated from the above frame counts |

Those numbers describe my filtered dataset and the subsequent frame selection in Siril, not the telescope's live-stack rejection statistics. I used Siril's Bayer drizzle at 1.00× for this stack; once the frames were registered and stacked, I separated the emission information and used an HOO colour combination (hydrogen-alpha in red, oxygen III in green and blue), followed by further stretching and refinement.

![Final HOO Spaghetti Nebula showing fine orange-red supernova filaments among stars](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-sh2-240-spaghetti-nebula-hoo.webp)

*SH2-240, Spaghetti Nebula — the processed LP-filter stack in an HOO palette. The final image represents independent processing, rather than an unedited output from the Seestar.*

The final result was the highlight of the week for me. It is not the kind of object that will reveal everything in the first few minutes, and I would not claim that the small telescope could capture every part of the enormous remnant in a single frame. What impressed me was that the faint structure was genuinely present in the data and could be brought out with time and careful processing.

## Wide fields, galaxies and dusty blue stars

I didn't want the review to be based entirely on filtered nebulae. Andromeda and the Pleiades were two very different broadband tests, with the added attraction of seeing how the telescope could handle targets that are affected by my usual urban background glow.

Andromeda is an excellent example of why a mosaic can be just as useful as additional aperture for a large target. The dark dust lanes, centre and companion galaxies all have room in the frame. A mosaic does take longer to acquire and process than a single field, so it is something to plan deliberately rather than treating a wider composition as a free upgrade.

![Processed Pleiades showing blue reflection nebulosity around bright stars](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-m45-pleiades.webp)

*M45, the Pleiades — my processed broadband result, showing the blue reflection nebulosity and the bright stars that illuminate it.*

M45 was a lovely reminder of what dark skies can offer. The blue dust around its stars was already apparent in the live feed, without the LP filter. The bright stars themselves are a challenge because their appearance can dominate the delicate dust during stretching. I wanted to retain both rather than simply push the background as hard as I could.

## A selection of the other results

I also spent time on a range of emission nebulae, from the instantly recognisable Orion region to the more intricate Jellyfish and North America Nebulae. These show how different targets respond to framing, filters and processing. They are all from the S30 Plus rental, not images from another smart telescope or a larger remote rig.

![Processed Jellyfish Nebula with red glowing arcs](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-ic443-jellyfish-nebula.webp)

*IC 443 — a processed Jellyfish Nebula image, with its curved emission structure. The nearby bright stars make halo and star management important.*

![North America Nebula processed in an HOO palette](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-ngc7000-north-america-nebula-hoo.webp)

*NGC 7000 — an HOO treatment of the North America Nebula, emphasising the contrasting emission in the Cygnus region.*

![Seestar Orion Nebula app export labelled 68 minutes](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-app-export-m42-orion.webp)

*M42 straight from the Seestar app export, labelled 68 minutes. An appealing result without my external workflow.*

![Processed Orion and Running Man nebulae showing pink and blue clouds](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-m42-orion-and-running-man.webp)

*M42 and the Running Man after my own processing. Orion's intense central region is a reminder that dynamic range is not solved by more integration alone.*

![Wide processed Heart and Soul region mosaic in orange and red](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-ngc1027-heart-and-soul-mosaic-hoo.webp)

*Heart and Soul region (IC 1805 and IC 1848) — a mosaic in an HOO-style presentation, framed around the NGC 1027 region.*

![Processed Horsehead Nebula and Flame Nebula](../../assets/images/Seestar-S30-Plus/s30-plus-dvo-ic434-horsehead-and-flame.webp)

*IC 434 and the Flame Nebula — the dark Horsehead silhouette against its emission background, with the glowing Flame nearby.*

## From live stacking to my own processing

The beauty of a smart telescope is that a newcomer can be watching a recognisable object emerge on screen without needing to learn an entire conventional imaging rig first. But the part that really interests me is what happens after the session. The individual FITS files give me the freedom to decide which frames to use, stack the data myself and experiment with different treatments.

- Download and organise the individual light frames, keeping filtered and unfiltered data separate.
- Register, assess and stack the selected frames in Siril; not every captured light needs to make it into the final image.
- For dual-band data, extract the emission channels and combine them where appropriate, for example in HOO.
- Work through gradient correction, colour balancing, stretching and star treatment as needed; I also used RC Astro tools on selected datasets.
- Finish the image and prepare the final export for sharing.

The exact workflow varies by target. The final images here are processed astrophotography, not identical app exports or a benchmark of the out-of-box automatic enhancement. I have included genuine app screenshots alongside them to show what was actually visible during capture. Where an exact final integration or processing sequence is not confirmed, I have not added a guessed figure.

## Bortle 1 versus my usual Bortle 6–7 skies

This was the aspect I was most excited about. At home a large part of my processing effort is spent trying to separate the target from the bright sky background. Dark skies can make a huge difference to the contrast of broad-spectrum subjects such as galaxies and reflection nebulae. A dual-band filter can help emission nebulae from light-polluted locations, but it cannot turn a bright urban sky into a dark one for every type of object.

The rental is not a controlled head-to-head comparison. I didn't capture matching datasets with precisely the same instrument, filter, exposure, integration time and processing at both sites. The targets, conditions and processing also varied. So I can't put a reliable number on the improvement or attribute all of it to the S30 Plus. What I can say is that the opportunity to collect substantial amounts of data under genuinely dark skies changed what I was willing to attempt.

## What I liked, and where there is room to improve

- **The target planning and framing:** being able to organise several targets and run an overnight plan made the remote access much more useful.
- **The breadth of targets:** the wide deep-sky field and mosaic options suited everything from broad nebula regions to Andromeda.
- **FITS access:** I could take ownership of the processing rather than being restricted to the live image.
- **Filter status:** I would like the active filter state to be even clearer in plans and live operation, especially when switching between broadband and emission targets remotely.
- **The time commitment:** faint targets still need many hours, mosaics require planning and downloading large sets of individual frames can take time. Automation does not remove the need for patience.
- **The scope of this test:** I cannot judge real-world battery endurance, physical setup, transport, daytime use or wide-angle performance from a hosted remote session.

## My verdict

The S30 Plus gave me what I hoped a smart telescope under dark skies could deliver: an easy way to start capturing, a practical way to plan a night's imaging, and enough flexibility in the data to produce images I could genuinely call my own.

Would I recommend it as a telescope to consider? For someone interested in extended deep-sky targets, mosaics and learning astrophotography without immediately buying a full traditional imaging rig, yes. For anyone expecting a tiny telescope to make every faint object effortless, I would temper those expectations. The Spaghetti Nebula result took hours of integration and a fair amount of work afterwards, which was very much part of the enjoyment.

I came away wanting to spend more time on difficult objects rather than simply race through the catalogue. With this rental, I was able to go far beyond the brief windows of sky I normally have available at home. It was a very different way to experience the hobby, and one I would happily revisit.

A big thank you to the team at Death Valley Observatories for making remote access possible. If you would like to know more about the observatory itself, you can read our [interview with Death Valley Observatories](https://ourastrojourney.co.uk/reviews/entries/death-valley-observatories-interview.html).

All astronomical images and app screenshots in this article are from my S30 Plus sessions at Death Valley Observatories. Processed images © Our Astro Journey. The Seestar app interface is shown for review and illustration. This article covers remote operation only.
