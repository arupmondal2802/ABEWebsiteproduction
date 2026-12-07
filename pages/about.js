import { updatePageMetadata } from '../lib/utils.js';
import { getRouteSeoConfig, renderServiceableAreasSectionHtml } from '../lib/seo.js';

export const renderAboutUsPage = () => {
    const container = document.getElementById('about-us-content');
    if (!container) return;

    const seo = getRouteSeoConfig('/about-us', window.location.origin);
    updatePageMetadata(seo.title, seo.description, seo.imageUrl, seo.structuredData, seo.canonicalPath);

    container.innerHTML = `
        <div class="about-us-container">
            <div class="about-us-hero-new">
                <h1>About A Big Engine — Doorstep Car Care in Krishnanagar &amp; Nadia</h1>
            </div>
            
            <div class="about-us-content-wrapper">
                <section class="about-section about-mission-section">
                    <h2 class="section-title">Our Mission</h2>
                    <p>"To redefine the car service experience across Krishnanagar, Nadia, and beyond by delivering unparalleled convenience, professional quality, and complete trust directly to your doorstep. We save you time so you can focus on what matters, confident that your vehicle is in the best hands."</p>
                </section>
                
                <section class="about-section">
                    <h2 class="section-title">The A Big Engine Difference</h2>
                    <p class="section-subtitle">Our commitment to excellence sets us apart. We bring a self-contained mobile workshop to your driveway with onboard water, inverter power, and trained specialists.</p>
                    <div class="difference-grid">
                        <div class="difference-card">
                            <div class="card-icon"><i class="fas fa-truck"></i></div>
                            <h3>Complete Convenience</h3>
                            <p>Every service, from a pH-neutral foam wash to scheduled maintenance and tyre replacement, is performed at your home or office. No more waiting rooms.</p>
                        </div>
                        <div class="difference-card">
                            <div class="card-icon"><i class="fas fa-users-cog"></i></div>
                            <h3>Skilled Professionals</h3>
                            <p>Our expert technicians are trained and equipped with commercial pressure washers, vacuum extractors, and diagnostic tools to handle your car with care.</p>
                        </div>
                        <div class="difference-card">
                            <div class="card-icon"><i class="fas fa-shield-alt"></i></div>
                            <h3>Quality Assured</h3>
                            <p>We use only genuine OEM spares, branded pH-neutral detailing chemicals, and transparent digital invoicing for complete peace of mind.</p>
                        </div>
                    </div>
                </section>

                <section class="about-section founder-section">
                    <div class="founder-image">
                        <img src="https://pub-d1d6c35dc7024f819f155246a42ea32b.r2.dev/Website%20Assets/Banners/abigenginefounder.webp" alt="Arkabrata Ghosh, Founder of A Big Engine" loading="lazy">
                    </div>
                    <div class="founder-quote">
                        <blockquote>“We started A Big Engine with a simple idea: car care shouldn’t be a chore. It should be a seamless part of your life. We are passionate about cars and even more passionate about providing a service that our customers love and trust.”</blockquote>
                        <cite>
                            Arkabrata Ghosh
                            <span>Founder, A Big Engine</span>
                        </cite>
                    </div>
                </section>
                
                <section class="about-section">
                    <h2 class="section-title">Our Core Values</h2>
                    <div class="values-grid">
                        <div class="value-card">
                            <div class="card-icon"><i class="fas fa-star"></i></div>
                            <h3>Quality</h3>
                        </div>
                        <div class="value-card">
                            <div class="card-icon"><i class="fas fa-clock"></i></div>
                            <h3>Convenience</h3>
                        </div>
                        <div class="value-card">
                            <div class="card-icon"><i class="fas fa-handshake"></i></div>
                            <h3>Trust</h3>
                        </div>
                    </div>
                </section>
            </div>

            ${renderServiceableAreasSectionHtml()}

            <section class="about-us-cta">
                <h2>Ready for a Better Car Service Experience?</h2>
                <p>Explore our wide range of doorstep car services across Krishnanagar and Nadia and book your slot today.</p>
                <a href="/services" data-nav-link class="btn">Explore Services</a>
            </section>
        </div>
    `;
};