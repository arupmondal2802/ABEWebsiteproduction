import { updatePageMetadata } from '../lib/utils.js';

export const renderLegalPoliciesPage = () => {
    const container = document.getElementById('legal-policies-content');
    if (!container) return;

    updatePageMetadata(
        'Legal Policies | A Big Engine',
        'Read our Privacy Policy, Terms & Conditions, and other legal policies that govern our services.'
    );

    container.innerHTML = `
        <div class="legal-page-container">
            <h1>Legal Policies</h1>

            <section id="legal-overview" class="legal-section">
                <h2>Our Commitment</h2>
                <p>Welcome to A BIG ENGINE’s Legal Policies page. We are committed to transparency, security, and professionalism in every aspect of our service. Below you will find our official policies that govern how we operate, how we protect your information, and how we handle transactions.</p>
                <ul class="legal-nav-list">
                    <li><a href="#privacy-policy">Privacy Policy <i class="fas fa-chevron-right"></i></a></li>
                    <li><a href="#terms-and-conditions">Terms & Conditions <i class="fas fa-chevron-right"></i></a></li>
                    <li><a href="#return-and-refund-policy">Return & Refund Policy <i class="fas fa-chevron-right"></i></a></li>
                    <li><a href="#cancellation-policy">Cancellation Policy <i class="fas fa-chevron-right"></i></a></li>
                    <li><a href="#payment-policy">Payment Policy <i class="fas fa-chevron-right"></i></a></li>
                    <li><a href="#warranty-policy">Warranty Policy <i class="fas fa-chevron-right"></i></a></li>
                </ul>
                <div class="contact-info">
                    <p><strong>For queries or assistance, please contact us:</strong></p>
                    <p>📧 Email: contact@abigengine.com</p>
                    <p>📞 Phone: 903893552</p>
                </div>
            </section>

            <section id="privacy-policy" class="legal-section">
                <h2>Privacy Policy</h2>
                <span class="effective-date">Effective Date: 2024-01-01</span>
                <p>At A BIG ENGINE, your privacy is very important to us. This Privacy Policy explains how we collect, use, and protect your information when you use our website, mobile application, or services.</p>
                <h3>1. Information We Collect</h3>
                <ul>
                    <li><strong>Personal Information:</strong> Name, phone number, email address, billing details, and location when you book a service.</li>
                    <li><strong>Vehicle Information:</strong> Details such as car model, tyre requirements, or service preferences.</li>
                    <li><strong>Usage Data:</strong> Information about how you use our website or app, such as pages visited, time spent, and clicks.</li>
                </ul>
                <h3>2. How We Use Your Information</h3>
                <ul>
                    <li>To process bookings and deliver our doorstep services.</li>
                    <li>To communicate with you about appointments, offers, and updates.</li>
                    <li>To improve our services and personalise your experience.</li>
                    <li>To meet legal and regulatory requirements.</li>
                </ul>
                <h3>3. Sharing of Information</h3>
                <p>We do not sell or rent your personal information. We may share it only with:</p>
                <ul>
                    <li>Our trusted service partners and technicians.</li>
                    <li>Payment gateways for secure transactions.</li>
                    <li>Authorities, if required by law.</li>
                </ul>
                <h3>4. Data Protection</h3>
                <p>We use industry-standard security measures to safeguard your data. However, no method of transmission over the internet is completely secure.</p>
                <h3>5. Your Rights</h3>
                <p>You may request to access, update, or delete your personal data by contacting us.</p>
                <h3>6. Updates to This Policy</h3>
                <p>We may update this Privacy Policy from time to time. Any changes will be posted here with a new “Effective Date.”</p>
            </section>

            <section id="terms-and-conditions" class="legal-section">
                <h2>Terms & Conditions</h2>
                <span class="effective-date">Effective Date: 2024-01-01</span>
                <p>Welcome to A BIG ENGINE. By accessing our website, mobile application, or using our doorstep services, you agree to the following Terms & Conditions. Please read them carefully.</p>
                <h3>1. Services</h3>
                <ul>
                    <li>We provide doorstep tyre fitting, wheel balancing, washing, detailing, accessories, and related automotive services.</li>
                    <li>Service availability may vary based on your location.</li>
                </ul>
                <h3>2. Bookings & Payments</h3>
                <ul>
                    <li>Bookings must be confirmed through our website, app, or customer support.</li>
                    <li>Full or partial payment may be required in advance through secure online payment gateways or cash on delivery (where applicable).</li>
                    <li>Prices are subject to change without prior notice, but confirmed bookings will not be affected.</li>
                </ul>
                <h3>3. Cancellations & Refunds</h3>
                <ul>
                    <li>Bookings can be cancelled up to 24 hours before the scheduled service.</li>
                    <li>Refunds, if applicable, will be processed through the original mode of payment within 7–10 business days.</li>
                </ul>
                <h3>4. Customer Responsibilities</h3>
                <ul>
                    <li>Ensure safe and accessible parking space for our service vehicle and technicians.</li>
                    <li>Provide accurate information regarding your vehicle and service requirements.</li>
                </ul>
                <h3>5. Liability</h3>
                <ul>
                    <li>While we ensure professional care, A BIG ENGINE is not liable for damages caused by inaccurate customer information, unsafe working conditions, or pre-existing vehicle issues.</li>
                    <li>We are not responsible for delays caused by traffic, weather, or unforeseen circumstances.</li>
                </ul>
                <h3>6. Intellectual Property</h3>
                <p>All website/app content, including logos, designs, and text, are owned by A BIG ENGINE. Copying or misuse is strictly prohibited.</p>
                <h3>7. Governing Law</h3>
                <p>These Terms & Conditions are governed by the laws of India. Any disputes shall be subject to the jurisdiction of the courts in West Bengal.</p>
            </section>

             <section id="return-and-refund-policy" class="legal-section">
                <h2>Return & Refund Policy</h2>
                <span class="effective-date">Effective Date: 2024-01-01</span>
                <p>At A BIG ENGINE, every product we sell is also installed and serviced by our team to ensure quality, safety, and performance. By purchasing and using our services, you agree to the following Return & Refund Policy:</p>
                <h3>1. Services</h3>
                <ul>
                    <li>If a service cannot be completed due to reasons on our side (e.g., equipment failure, technician unavailability), you are entitled to a full refund.</li>
                    <li>If a service is cancelled by you at least 24 hours before the scheduled time, you will receive a full refund.</li>
                    <li>Cancellations made less than 24 hours before the service may incur a cancellation fee or partial refund.</li>
                    <li>⚠️ Once a service has been completed, no refunds or returns are possible.</li>
                </ul>
                <h3>2. Products (Tyres, Accessories, etc.)</h3>
                <ul>
                    <li>All products sold by us are installed and serviced by our team to maintain quality.</li>
                    <li>⚠️ Once a product has been installed or delivered, it cannot be returned or refunded.</li>
                    <li>Any future concerns or issues will be resolved through our after-sales service and support, not through refunds or product returns.</li>
                    <li>Special-order or customised products are non-returnable and non-refundable.</li>
                </ul>
                <h3>3. Refund Method</h3>
                <ul>
                    <li>Approved refunds (in cases of advance cancellation or incomplete service) will be processed through the original mode of payment.</li>
                    <li>Refunds may take 7–10 business days to reflect in your account, depending on your bank or payment provider.</li>
                </ul>
            </section>
            
            <section id="cancellation-policy" class="legal-section">
                <h2>Cancellation Policy</h2>
                <span class="effective-date">Effective Date: 2024-01-01</span>
                <p>This policy explains how and when you can cancel bookings.</p>
                <ul>
                    <li>Cancellations made 24 hours in advance are fully refundable.</li>
                    <li>Late cancellations made less than 24 hours before the scheduled service time may incur charges or result in a partial refund.</li>
                </ul>
            </section>

            <section id="payment-policy" class="legal-section">
                <h2>Payment Policy</h2>
                <span class="effective-date">Effective Date: 2024-01-01</span>
                <p>At A BIG ENGINE, we ensure that payments are simple, secure, and transparent. This Payment Policy explains the payment methods we accept and the conditions under which payments are made.</p>
                <h3>1. Accepted Payment Methods</h3>
                <p>We currently accept the following payment options:</p>
                <ul>
                    <li><strong>Cash:</strong> Payment in cash can be made directly to our technician after service or product installation (where applicable).</li>
                    <li><strong>Online Payments via Razorpay:</strong> Secure payments through credit card, debit card, UPI, net banking, and popular digital wallets, powered by Razorpay.</li>
                    <li><strong>EMI via Bajaj Finserv:</strong> Flexible EMI options are available for eligible products and services, subject to approval by Bajaj Finserv.</li>
                </ul>
                <h3>2. Advance Payments</h3>
                <ul>
                    <li>For certain products (such as special orders, tyres, batteries, or high-value accessories) and specific services, advance payment is required at the time of booking.</li>
                    <li>⚠️ The amount of advance will be communicated during booking and is strictly non-refundable once the product is ordered.</li>
                    <li>The balance payment, if applicable, must be settled upon service completion or product installation.</li>
                </ul>
                 <h3>3. Payment Terms</h3>
                <ul>
                    <li>Full payment is required at the time of service or installation, unless advance terms apply.</li>
                    <li>EMI transactions are subject to Bajaj Finserv’s eligibility, terms, and approval.</li>
                    <li>For online payments, customers are redirected to Razorpay’s secure payment gateway. A BIG ENGINE does not store any card, UPI, or banking details.</li>
                </ul>
                <h3>4. Refunds on Payments</h3>
                <ul>
                    <li>Refunds (if applicable, as per our Return & Refund Policy or Cancellation Policy) will be made through the original mode of payment.</li>
                    <li>Refunds for EMI transactions will follow Bajaj Finserv’s refund terms and timelines.</li>
                    <li>⚠️ Advance payments for ordered products are non-refundable.</li>
                </ul>
            </section>

            <section id="warranty-policy" class="legal-section">
                <h2>Warranty Policy</h2>
                <span class="effective-date">Effective Date: 2024-01-01</span>
                <p>At A BIG ENGINE, we ensure every product is installed and serviced by our skilled team for maximum safety and performance. Please note the following warranty terms:</p>
                <h3>1. Manufacturer’s Warranty (Products)</h3>
                <ul>
                    <li>All tyres, batteries, accessories, and other products sold by A BIG ENGINE carry the original manufacturer’s warranty.</li>
                    <li>Warranty terms, coverage period, and claim procedures are determined by the respective manufacturer, not by A BIG ENGINE.</li>
                    <li>Customers must follow the manufacturer’s rules, terms, and conditions for warranty claims (e.g., defects, replacements).</li>
                    <li>⚠️ A BIG ENGINE is not responsible for manufacturer defects but will assist you in coordinating warranty claims with the brand.</li>
                </ul>
                <h3>2. Service Warranty (Installation & Workmanship)</h3>
                <ul>
                    <li>Installation and service are carried out by our trained team.</li>
                    <li>If any issue arises due to installation or workmanship, A BIG ENGINE will provide necessary corrections or servicing at no additional cost within a reasonable period.</li>
                </ul>
                <h3>3. Warranty Exclusions</h3>
                <ul>
                    <li>Normal wear and tear, accidents, misuse, or negligence are not covered under any warranty.</li>
                    <li>Warranty does not apply if the product has been tampered with, reinstalled by unauthorised service providers, or damaged after installation.</li>
                </ul>
                <h3>4. Support & Claims</h3>
                <p>For manufacturer warranty claims, we will guide you through the process and assist with required documentation. For service-related issues, please contact us directly.</p>
            </section>
        </div>
    `;

    // Add smooth scrolling for anchor links within the page
    container.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const targetId = this.getAttribute('href');
            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                targetElement.scrollIntoView({
                    behavior: 'smooth'
                });
            }
        });
    });
};
