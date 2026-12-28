// Structured legal copy for the six TranzLife Biosciences policies (matches the existing policy documents verbatim).
export const POLICIES = [
  {
    key: 'terms',
    title: 'Terms & Conditions',
    blocks: [
      { t: 'h3', text: '1. Acceptance of Terms' },
      { t: 'p', text: 'These Terms & Conditions govern access to and use of the TranzLife Biosciences website, products, services and digital platforms (“Website”).' },
      { t: 'p', text: 'By accessing the Website, placing an order or using our services, you agree to these terms.' },

      { t: 'h3', text: '2. About TranzLife' },
      { t: 'p', text: 'TranzLife Biosciences is engaged in the development, marketing and distribution of innovative biotechnology, wellness, nutraceutical and related products and services.' },
      { t: 'p', text: 'Our objective is to combine natural intelligence, scientific research and technology to support improved health and wellbeing.' },

      { t: 'h3', text: '3. Eligibility' },
      { t: 'p', text: 'Users must have the legal capacity to enter into binding agreements under applicable Indian law.' },
      { t: 'p', text: 'Individuals below 18 years should use the Website only with appropriate parental or guardian involvement.' },

      { t: 'h3', text: '4. Product Information' },
      { t: 'p', text: 'We endeavour to ensure that product descriptions, ingredients, specifications, images, pricing and availability are accurate.' },
      { t: 'p', text: 'However:' },
      {
        t: 'ul',
        items: [
          'Product images may differ slightly from actual packaging.',
          'Formulations and packaging may change in accordance with applicable regulations.',
          'Product availability is subject to stock and manufacturing conditions.',
          'Product-specific directions, warnings and labels must be followed.'
        ]
      },

      { t: 'h3', text: '5. Health and Wellness Disclaimer' },
      { t: 'p', text: 'Products marketed by TranzLife are not intended to replace professional medical diagnosis, treatment or advice.' },
      { t: 'p', text: 'Customers should review product ingredients, allergen information, warnings and directions before use.' },
      { t: 'p', text: 'Individuals with existing medical conditions, pregnant or breastfeeding individuals, and those taking medication should seek appropriate professional advice before using relevant products.' },
      { t: 'p', text: 'No product should be interpreted as guaranteeing prevention, diagnosis, treatment or cure of a disease unless expressly authorised under applicable law.' },

      { t: 'h3', text: '6. Orders and Payments' },
      { t: 'p', text: 'All orders are subject to acceptance and product availability.' },
      { t: 'p', text: 'TranzLife reserves the right to cancel orders in circumstances including:' },
      {
        t: 'ul',
        items: [
          'Incorrect product pricing.',
          'Suspected fraudulent transactions.',
          'Unavailability of products.',
          'Technical or payment processing errors.',
          'Legal or regulatory restrictions.'
        ]
      },
      { t: 'p', text: 'Payments must be made through authorised payment methods displayed on the Website.' },

      { t: 'h3', text: '7. Pricing and Taxes' },
      { t: 'p', text: 'Prices displayed shall be in Indian Rupees unless otherwise stated.' },
      { t: 'p', text: 'Applicable taxes, delivery charges and other fees will be displayed during checkout wherever applicable.' },
      { t: 'p', text: 'TranzLife reserves the right to revise prices prospectively.' },

      { t: 'h3', text: '8. Intellectual Property' },
      { t: 'p', text: 'All trademarks, logos, product names, designs, graphics, photographs, content, formulations, website materials and proprietary information belonging to TranzLife are protected by applicable intellectual property laws.' },
      { t: 'p', text: 'The TranzLife name, logo, brand identity and tagline “Innovating Life Beyond Limits” may not be reproduced or commercially used without prior written permission.' },

      { t: 'h3', text: '9. User Responsibilities' },
      { t: 'p', text: 'Users agree not to:' },
      {
        t: 'ul',
        items: [
          'Provide false or misleading information.',
          'Misuse the Website.',
          'Attempt unauthorised access to systems.',
          'Upload malicious software.',
          'Copy or reproduce proprietary content without permission.',
          'Use the Website for unlawful purposes.'
        ]
      },

      { t: 'h3', text: '10. Third-Party Services' },
      { t: 'p', text: 'The Website may integrate third-party payment gateways, delivery partners, analytics services and external platforms. Their services are subject to their respective terms and policies.' },

      { t: 'h3', text: '11. Limitation of Liability' },
      { t: 'p', text: 'To the extent permitted by law, TranzLife shall not be liable for indirect or consequential losses arising from unauthorised website use, service interruptions or third-party platform failures.' },
      { t: 'p', text: 'Nothing in these terms excludes liability that cannot legally be excluded or limits statutory consumer rights.' },

      { t: 'h3', text: '12. Suspension and Termination' },
      { t: 'p', text: 'TranzLife may restrict or suspend access to the Website where there is suspected fraud, misuse, unlawful activity or violation of these terms.' },

      { t: 'h3', text: '13. Changes to Terms' },
      { t: 'p', text: 'We may revise these Terms & Conditions periodically. Updated terms will be published on the Website.' },

      { t: 'h3', text: '14. Governing Law' },
      { t: 'p', text: 'These Terms & Conditions are governed by the laws of India and subject to the jurisdiction of competent Indian courts.' },

      { t: 'h3', text: '15. Contact' },
      { t: 'p', text: 'For questions about these Terms & Conditions, please contact:' },
      {
        t: 'address',
        lines: [
          [{ b: 'TranzLife Biosciences' }],
          ['Email: ', { a: 'info@tranzlife.in', href: 'mailto:info@tranzlife.in' }],
          ['Telephone: ', { a: '9150394443', href: 'tel:+919150394443' }],
          ['Registered Office: TRANZ LIFE BIO SCIENCES PVT LTD'],
          ['CIN: U26600TN2026PTC190497'],
          ['6, Flat 2D, 2nd Floor, Desk No 31,'],
          ['Queenscourt, Montieth Road,'],
          ['Egmore, Chennai - 600 008']
        ]
      }
    ]
  },

  {
    key: 'shipping',
    title: 'Shipping & Delivery Policy',
    blocks: [
      { t: 'p', text: 'TranzLife Biosciences aims to provide reliable and timely delivery of products purchased through its authorised online platforms.' },
      { t: 'p', text: 'This policy explains our order processing, shipping, delivery and shipment-related procedures.' },

      { t: 'h3', text: '1. Delivery Coverage' },
      { t: 'p', text: 'We intend to offer delivery across serviceable locations in India.' },
      { t: 'p', text: 'Delivery availability depends on the customer’s PIN code, logistics partner coverage and product availability.' },
      { t: 'p', text: 'International deliveries, where offered, will be governed by applicable export, customs and import regulations.' },

      { t: 'h3', text: '2. Order Processing' },
      { t: 'p', text: 'Orders are processed after successful payment confirmation.' },
      { t: 'p', text: 'Estimated processing time: 1–3 business days, subject to stock availability and operational conditions.' },
      { t: 'p', text: 'Orders placed on weekends or public holidays may be processed on the next business day.' },

      { t: 'h3', text: '3. Estimated Delivery Time' },
      { t: 'p', text: 'Indicative delivery timelines:' },
      {
        t: 'ul',
        items: [
          'Metro cities: 3–7 business days.',
          'Other urban locations: 5–8 business days.',
          'Remote locations: 7–12 business days.'
        ]
      },
      { t: 'p', text: 'These are indicative estimates, not guaranteed delivery commitments.' },

      { t: 'h3', text: '4. Shipping Charges' },
      { t: 'p', text: 'Shipping charges, if applicable, will be displayed at checkout before payment confirmation.' },
      {
        t: 'p',
        text: 'Cash on delivery, where offered (orders up to ₹1,500 to PIN codes where our courier partner collects cash), carries the courier’s cash-collection charge in addition to the delivery charge; on orders eligible for free delivery, only that charge applies. The exact amount is shown at checkout before the order is placed, and is paid to the delivery partner in cash or by UPI on delivery.'
      },
      { t: 'p', text: 'Promotional free-shipping offers may be subject to minimum order values or other stated conditions.' },

      { t: 'h3', text: '5. Order Tracking' },
      { t: 'p', text: 'Where tracking is supported, customers will receive shipment tracking details through email, SMS or other registered communication channels.' },

      { t: 'h3', text: '6. Incorrect Address' },
      { t: 'p', text: 'Customers are responsible for providing accurate delivery details.' },
      { t: 'p', text: 'TranzLife will not be responsible for delays or failed deliveries caused by incorrect or incomplete addresses provided by customers.' },

      { t: 'h3', text: '7. Damaged or Missing Deliveries' },
      { t: 'p', text: 'Customers should report:' },
      {
        t: 'ul',
        items: [
          'Damaged packaging.',
          'Missing products.',
          'Incorrect products.',
          'Tampered shipments.'
        ]
      },
      { t: 'p', text: 'Please contact us within 48 hours of delivery with the order number and supporting photographs, where available.' },
      { t: 'p', text: 'This reporting period is intended to help investigate claims and does not restrict statutory consumer rights.' },

      { t: 'h3', text: '8. Delivery Delays' },
      { t: 'p', text: 'Delivery may be affected by:' },
      {
        t: 'ul',
        items: [
          'Weather conditions.',
          'Natural disasters.',
          'Transportation disruptions.',
          'Regulatory restrictions.',
          'Logistics partner delays.',
          'Other circumstances beyond reasonable control.'
        ]
      },
      { t: 'p', text: 'We will make reasonable efforts to communicate significant delays.' },

      { t: 'h3', text: '9. Undelivered Orders' },
      { t: 'p', text: 'Where a shipment is returned due to failed delivery, TranzLife may contact the customer to arrange redelivery or process an eligible refund.' },
      { t: 'p', text: 'Any additional shipping charges will be communicated before redelivery.' },

      { t: 'h3', text: '10. Need Help?' },
      {
        t: 'p',
        parts: [
          'For questions about your delivery, go to ',
          { a: 'My Orders', href: 'account.html#orders' },
          ', select your order and choose “Need help with this order?”. You can also email ',
          { a: 'info@tranzlife.in', href: 'mailto:info@tranzlife.in' },
          ' or call ',
          { a: '9150394443', href: 'tel:+919150394443' },
          '.'
        ]
      }
    ]
  },

  {
    key: 'refunds',
    title: 'Cancellation & Refund Policy',
    blocks: [
      { t: 'p', text: 'TranzLife Biosciences is committed to providing a transparent and fair cancellation, return and refund process.' },
      { t: 'p', text: 'This policy applies to purchases made through authorised TranzLife online sales channels.' },

      { t: 'h3', text: '1. Order Cancellation' },
      { t: 'p', text: 'Customers may request cancellation before the order has been dispatched.' },
      { t: 'p', text: 'Cancellation requests must be submitted using the registered email address or contact number.' },
      { t: 'p', text: 'Once an order has been dispatched, cancellation may not be possible. Customers may instead be eligible for a return or refund under the applicable provisions of this policy and law.' },

      { t: 'h3', text: '2. Eligible Returns' },
      { t: 'p', text: 'A return or replacement may be considered in circumstances including:' },
      {
        t: 'ul',
        items: [
          'Product received in damaged condition.',
          'Incorrect product delivered.',
          'Manufacturing defect.',
          'Product substantially different from its description.',
          'Missing items in the order.',
          'Other circumstances where a return or refund is required under applicable consumer law.'
        ]
      },

      { t: 'h3', text: '3. Health and Hygiene Products' },
      { t: 'p', text: 'For reasons of product safety and hygiene, opened, used or tampered consumable products may not ordinarily qualify for return due to a change of mind.' },
      { t: 'p', text: 'However, this restriction does not affect a customer’s statutory rights concerning defective, damaged, incorrect, misrepresented or otherwise legally returnable products.' },

      { t: 'h3', text: '4. Return Request Procedure' },
      { t: 'p', text: 'Customers should submit a return or replacement request with:' },
      {
        t: 'ul',
        items: [
          'Order ID.',
          'Customer name.',
          'Registered mobile number or email.',
          'Reason for the request.',
          'Photographs or supporting evidence, where applicable.'
        ]
      },
      { t: 'p', text: 'Our customer support team will review the request and communicate the next steps.' },

      { t: 'h3', text: '5. Refund Eligibility' },
      { t: 'p', text: 'Refunds may be provided in the following circumstances:' },
      {
        t: 'ul',
        items: [
          'Order cancellation approved before dispatch.',
          'Product unavailable after payment.',
          'Duplicate payment.',
          'Eligible defective or damaged product claims.',
          'Incorrect product delivery.',
          'Other circumstances requiring a refund under applicable law.'
        ]
      },

      { t: 'h3', text: '6. Refund Processing' },
      { t: 'p', text: 'Once a refund is approved, it will ordinarily be initiated through the original payment method or another mutually agreed lawful method.' },
      { t: 'p', text: 'Indicative processing time:' },
      {
        t: 'ul',
        items: [
          'Refund initiation: Within 3–5 business days after approval.',
          'Bank/payment provider credit: Subject to the payment provider’s processing timelines.'
        ]
      },
      { t: 'p', text: 'Customers will be notified when the refund is initiated.' },

      { t: 'h3', text: '7. Replacement' },
      { t: 'p', text: 'Where an eligible product is damaged, defective or incorrectly delivered, TranzLife may offer a replacement, subject to product availability and applicable law.' },

      { t: 'h3', text: '8. Non-Refundable Circumstances' },
      { t: 'p', text: 'A return or refund may ordinarily be declined for:' },
      {
        t: 'ul',
        items: [
          'Change of mind after delivery, where no statutory return right applies.',
          'Incorrect product selection by the customer.',
          'Damage caused by improper storage or handling after delivery.',
          'Products returned without their original components, where relevant to the claim.'
        ]
      },
      { t: 'p', text: 'These exclusions will not apply where they would unlawfully restrict a consumer’s statutory rights.' },

      { t: 'h3', text: '9. Shipping Charges' },
      { t: 'p', text: 'Original shipping charges and return shipping charges will be handled in accordance with applicable law and the circumstances of the claim.' },

      { t: 'h3', text: '10. Grievance Resolution' },
      { t: 'p', text: 'Customers may escalate unresolved refund or cancellation concerns to our designated grievance officer.' },

      { t: 'h3', text: '11. Need Help?' },
      {
        t: 'p',
        parts: [
          'To cancel an order, request a return or replacement, or ask about a refund, go to ',
          { a: 'My Orders', href: 'account.html#orders' },
          ', select your order and choose “Need help with this order?”. You can also email ',
          { a: 'info@tranzlife.in', href: 'mailto:info@tranzlife.in' },
          ' or call ',
          { a: '9150394443', href: 'tel:+919150394443' },
          '.'
        ]
      }
    ]
  },

  {
    key: 'disclaimer',
    title: 'Product & Health Disclaimer',
    blocks: [
      { t: 'h3', text: '1. General Information' },
      { t: 'p', text: 'The information presented on the TranzLife Biosciences Website is intended for general informational, educational and product awareness purposes.' },
      { t: 'p', text: 'It should not be interpreted as a substitute for professional medical advice, diagnosis or treatment.' },

      { t: 'h3', text: '2. Product Classification' },
      { t: 'p', text: 'TranzLife may offer products falling under different regulatory categories, including:' },
      {
        t: 'ul',
        items: [
          'Nutraceuticals.',
          'Health supplements.',
          'Food products.',
          'Herbal and botanical formulations.',
          'Other healthcare and biotechnology-related products.'
        ]
      },
      { t: 'p', text: 'Each product shall be marketed, labelled and distributed in accordance with its applicable regulatory classification and approvals.' },

      { t: 'h3', text: '3. No Medical Advice' },
      { t: 'p', text: 'Information about ingredients, traditional uses, scientific research and wellness benefits is not intended to establish a doctor-patient relationship.' },
      { t: 'p', text: 'Users should consult a qualified healthcare professional before starting, stopping or modifying any treatment or supplementation programme.' },

      { t: 'h3', text: '4. Individual Results' },
      { t: 'p', text: 'Product responses may vary between individuals depending on several factors, including:' },
      {
        t: 'ul',
        items: [
          'Age.',
          'Diet.',
          'Lifestyle.',
          'General health.',
          'Individual sensitivities.',
          'Existing medical conditions.'
        ]
      },
      { t: 'p', text: 'TranzLife does not guarantee identical results for every customer.' },

      { t: 'h3', text: '5. Ingredients and Allergens' },
      { t: 'p', text: 'Customers should carefully review the product label, ingredient list, allergen declarations, recommended dosage and usage instructions before consumption.' },
      { t: 'p', text: 'Discontinue use and seek appropriate medical advice if an adverse reaction occurs.' },

      { t: 'h3', text: '6. Regulatory Compliance and Product Claims' },
      { t: 'p', text: 'All product claims, health benefits, advertisements and promotional statements must comply with the applicable requirements of FSSAI, AYUSH and other competent regulatory authorities, depending on the product classification.' },
      { t: 'p', text: 'No product will be represented as a medicine or as a cure for a disease unless specifically authorised under applicable law.' },

      { t: 'h3', text: '7. Scientific and Research Information' },
      { t: 'p', text: 'References to scientific studies, biotechnology, clinical research, traditional knowledge or emerging technologies are provided for informational purposes.' },
      { t: 'p', text: 'Research findings may not necessarily establish the efficacy or suitability of a particular finished product.' },

      { t: 'h3', text: '8. Third-Party Information' },
      { t: 'p', text: 'Certain information may be sourced from scientific publications, academic institutions, research organisations or other third-party sources.' },
      { t: 'p', text: 'TranzLife makes reasonable efforts to ensure accuracy but does not warrant that all external information is complete or current.' },

      { t: 'h3', text: '9. Emergency Situations' },
      { t: 'p', text: 'Our products and Website must not be used as substitutes for emergency medical services or urgent medical treatment.' },

      { t: 'h3', text: '10. Customer Support' },
      {
        t: 'p',
        parts: [
          'If you have a query or concern about any of our products, their use or their suitability for you, please contact us at ',
          { a: 'info@tranzlife.in', href: 'mailto:info@tranzlife.in' },
          ' or call ',
          { a: '9150394443', href: 'tel:+919150394443' },
          '.'
        ]
      }
    ]
  },

  {
    key: 'grievance',
    title: 'Contact & Grievance Redressal Policy',
    blocks: [
      { t: 'h3', text: '1. Our Commitment' },
      { t: 'p', text: 'TranzLife Biosciences is committed to providing responsive customer service, transparent communication and a structured grievance redressal mechanism.' },
      { t: 'p', text: 'Customers, website visitors, distributors and business partners may contact us regarding products, orders, payments, delivery, privacy and other concerns.' },

      { t: 'h3', text: '2. Categories of Enquiries' },
      { t: 'p', text: 'We accept enquiries relating to:' },
      {
        t: 'ul',
        items: [
          'Product information.',
          'Orders and payments.',
          'Shipping and delivery.',
          'Cancellation and refunds.',
          'Product quality and complaints.',
          'Distribution and dealership opportunities.',
          'Business partnerships.',
          'Corporate enquiries.',
          'Privacy and personal data requests.',
          'Website-related technical issues.'
        ]
      },

      { t: 'h3', text: '3. Grievance Submission' },
      { t: 'p', text: 'Customers may submit grievances through:' },
      {
        t: 'ul',
        items: [
          'Official customer support email.',
          'Website contact form.',
          'Official business telephone number.',
          'Other officially published communication channels.'
        ]
      },
      { t: 'p', text: 'Please provide the order number, relevant details and supporting documents wherever applicable.' },

      { t: 'h3', text: '4. Grievance Officer' },
      {
        t: 'address',
        lines: [
          ['TRANZ LIFE BIO SCIENCES PVT LTD'],
          ['CIN: U26600TN2026PTC190497'],
          ['6, Flat 2D, 2nd Floor, Desk No 31,'],
          ['Queenscourt, Montieth Road,'],
          ['Egmore, Chennai - 600 008']
        ]
      },

      { t: 'h3', text: '5. Complaint Acknowledgement' },
      { t: 'p', text: 'TranzLife will endeavour to acknowledge customer grievances within 48 hours of receipt.' },
      { t: 'p', text: 'For e-commerce operations, statutory acknowledgement and resolution requirements will be followed, including applicable requirements under the Consumer Protection (E-Commerce) Rules.' },

      { t: 'h3', text: '6. Resolution Timelines' },
      { t: 'p', text: 'We aim to resolve ordinary customer grievances within 7–15 business days, depending on the complexity of the issue.' },
      { t: 'p', text: 'Where an investigation or third-party intervention is necessary, additional time may be required.' },
      { t: 'p', text: 'All statutory complaint-resolution deadlines will take precedence over these indicative service targets.' },

      { t: 'h3', text: '7. Product Quality Complaints' },
      { t: 'p', text: 'Product quality complaints should include:' },
      {
        t: 'ul',
        items: [
          'Product name.',
          'Batch or lot number.',
          'Manufacturing and expiry details.',
          'Purchase invoice or order reference.',
          'Description of the issue.',
          'Photographs, where relevant.'
        ]
      },
      { t: 'p', text: 'Where necessary, TranzLife may investigate the complaint in coordination with the manufacturer, supplier or relevant quality team.' },

      { t: 'h3', text: '8. Privacy Complaints' },
      {
        t: 'p',
        parts: [
          'Requests relating to personal information, consent withdrawal, correction or erasure will be handled through the Privacy Contact identified in our ',
          { a: 'Privacy Policy', href: '#privacy' },
          '.'
        ]
      },

      { t: 'h3', text: '9. Escalation' },
      { t: 'p', text: 'If a customer is dissatisfied with the initial response, the matter may be escalated to the designated Grievance Officer.' },
      { t: 'p', text: 'Customers retain the right to approach competent consumer authorities or other statutory forums available under applicable law.' },

      { t: 'h3', text: '10. Customer Support' },
      {
        t: 'p',
        parts: [
          'If you have a query, concern or complaint in relation to our products, orders, payments or services, please contact us at ',
          { a: 'info@tranzlife.in', href: 'mailto:info@tranzlife.in' },
          ' or call ',
          { a: '9150394443', href: 'tel:+919150394443' },
          '.'
        ]
      },
      {
        t: 'p',
        parts: [
          'You can reach our customer support team for any queries or complaints related to your order by going to ',
          { a: 'My Orders', href: 'account.html#orders' },
          ', selecting your order and choosing “Need help with this order?”, or through the ',
          { a: 'contact form', href: 'index.html#contact', quick: true },
          ' on our website.'
        ]
      },
      { t: 'sign', text: 'Our Commitment: Your Trust. Our Responsibility.' }
    ]
  },

  {
    key: 'privacy',
    title: 'Privacy Policy',
    blocks: [
      { t: 'p', text: 'TranzLife Biosciences (“TranzLife”, “we”, “our” or “us”) respects your privacy and is committed to protecting the personal information of visitors, customers, business partners, distributors and other individuals who interact with our website and services.' },
      { t: 'p', text: 'This Privacy Policy explains how we collect, use, store, process, disclose and protect personal information when you:' },
      {
        t: 'ul',
        items: [
          'Visit our website.',
          'Browse or purchase our products.',
          'Submit an enquiry through our contact forms.',
          'Register your interest in our products or services.',
          'Contact us for retail, distribution or corporate partnerships.',
          'Subscribe to our communications or marketing updates.',
          'Interact with our digital platforms and online services.'
        ]
      },
      { t: 'p', text: 'By accessing our website or voluntarily providing your personal information, you acknowledge that you have read this Privacy Policy.' },

      { t: 'h3', text: '1. Information We Collect' },
      { t: 'p', text: 'Depending on how you interact with TranzLife, we may collect the following categories of information.' },
      { t: 'h4', text: 'A. Personal Identification Information' },
      {
        t: 'ul',
        items: [
          'Full name.',
          'Email address.',
          'Mobile or telephone number.',
          'Communication details.',
          'Company or organisation name.',
          'Business designation.'
        ]
      },
      { t: 'h4', text: 'B. Transaction and Purchase Information' },
      { t: 'p', text: 'When you purchase or attempt to purchase our products, we may collect:' },
      {
        t: 'ul',
        items: [
          'Billing and shipping addresses.',
          'Products purchased.',
          'Order details and transaction references.',
          'Payment status.',
          'Delivery and fulfilment information.'
        ]
      },
      { t: 'p', text: 'Payment card numbers, UPI PINs, passwords and other confidential payment credentials should be handled by authorised payment service providers and not stored by TranzLife unless specifically required and lawfully permitted.' },
      { t: 'h4', text: 'C. Website and Technical Information' },
      { t: 'p', text: 'We may automatically collect:' },
      {
        t: 'ul',
        items: [
          'IP address.',
          'Browser type and version.',
          'Device and operating system information.',
          'Website usage and browsing activity.',
          'Pages visited and time spent on the website.',
          'Cookies and similar tracking technologies.'
        ]
      },
      { t: 'h4', text: 'D. Enquiry and Communication Information' },
      { t: 'p', text: 'Information you voluntarily provide through our website, email, telephone or other communication channels, including:' },
      {
        t: 'ul',
        items: [
          'Product-related enquiries.',
          'Ingredient and formulation questions.',
          'Retail and distribution enquiries.',
          'Corporate wellness enquiries.',
          'Feedback, suggestions and complaints.'
        ]
      },
      { t: 'h4', text: 'E. Product-Related and Wellness Information' },
      { t: 'p', text: 'If you voluntarily share information about product preferences, allergies, sensitivities or other wellness-related matters, we may process such information only where necessary, for the stated purpose and subject to applicable law and appropriate safeguards.' },
      { t: 'p', text: 'We do not intend to collect unnecessary personal or medical information.' },

      { t: 'h3', text: '2. Purpose of Collecting Information' },
      { t: 'p', text: 'TranzLife may use your personal information for the following purposes:' },
      {
        t: 'ol',
        items: [
          'To respond to your enquiries and requests.',
          'To process orders, payments and deliveries.',
          'To provide customer support and after-sales assistance.',
          'To communicate product information, availability and updates.',
          'To improve our website, products and customer experience.',
          'To develop and maintain relationships with distributors, retailers and business partners.',
          'To send promotional communications where you have provided the required consent.',
          'To prevent fraud, misuse and unauthorised access.',
          'To maintain business, financial and statutory records.',
          'To comply with applicable laws, regulations and lawful government requests.'
        ]
      },
      { t: 'p', text: 'We will not use your personal information for purposes unrelated to those disclosed to you without obtaining the required consent or other lawful basis.' },

      { t: 'h3', text: '3. Consent and Legal Basis for Processing' },
      { t: 'p', text: 'TranzLife processes personal data in accordance with applicable Indian data protection laws, including the Digital Personal Data Protection Act, 2023, and the applicable rules and notifications.' },
      { t: 'p', text: 'Where consent is required, we will seek your free, specific, informed, unconditional and unambiguous consent through a clear affirmative action.' },
      { t: 'p', text: 'You may withdraw your consent at any time by contacting us through the details provided in this policy.' },
      { t: 'p', text: 'Withdrawal of consent will not affect the lawfulness of processing carried out before such withdrawal. It may, however, affect our ability to provide certain services.' },

      { t: 'h3', text: '4. Cookies and Tracking Technologies' },
      { t: 'p', text: 'Our website may use cookies and similar technologies to:' },
      {
        t: 'ul',
        items: [
          'Improve website functionality.',
          'Remember user preferences.',
          'Understand website traffic and visitor behaviour.',
          'Enhance security.',
          'Analyse website performance.',
          'Improve our digital marketing activities.'
        ]
      },
      { t: 'p', text: 'You may manage or disable cookies through your browser settings. Certain website features may not function properly if cookies are disabled.' },
      { t: 'p', text: 'Where required, we will obtain appropriate consent before using non-essential cookies or tracking technologies.' },

      { t: 'h3', text: '5. Sharing and Disclosure of Information' },
      { t: 'p', text: 'TranzLife does not sell or rent your personal information to third parties.' },
      { t: 'p', text: 'However, we may share relevant information with trusted service providers and authorised parties for legitimate business purposes, including:' },
      {
        t: 'ul',
        items: [
          'Payment gateway and banking partners.',
          'Logistics and delivery service providers.',
          'Website hosting and technology service providers.',
          'Customer relationship management platforms.',
          'Marketing and communication service providers.',
          'Professional consultants, auditors and legal advisors.',
          'Government authorities and regulatory bodies where legally required.'
        ]
      },
      { t: 'p', text: 'Such parties may process information only for authorised purposes and subject to appropriate contractual, confidentiality and security safeguards.' },
      { t: 'p', text: 'We may also disclose information where necessary to protect our legal rights, prevent fraud or comply with applicable laws.' },

      { t: 'h3', text: '6. Data Storage and Security' },
      { t: 'p', text: 'TranzLife takes reasonable technical and organisational measures to protect personal information against:' },
      {
        t: 'ul',
        items: [
          'Unauthorised access.',
          'Accidental loss or destruction.',
          'Unauthorised disclosure.',
          'Alteration or misuse.',
          'Cybersecurity threats.'
        ]
      },
      { t: 'p', text: 'Depending on the nature of the information and the services used, security measures may include access controls, encryption, secure hosting, authentication and monitoring.' },
      { t: 'p', text: 'While we make reasonable efforts to protect your information, no internet-based system or electronic storage method can guarantee absolute security.' },

      { t: 'h3', text: '7. Data Retention' },
      { t: 'p', text: 'We retain personal information only for as long as necessary to fulfil the purposes for which it was collected, including:' },
      {
        t: 'ul',
        items: [
          'Processing and fulfilling orders.',
          'Providing customer support.',
          'Maintaining financial and business records.',
          'Complying with statutory and regulatory obligations.',
          'Resolving disputes and enforcing legal rights.'
        ]
      },
      { t: 'p', text: 'When personal information is no longer required, we will take appropriate steps to delete or anonymise it, subject to applicable legal retention requirements.' },

      { t: 'h3', text: '8. Your Privacy Rights' },
      { t: 'p', text: 'Subject to applicable law, you may have the right to:' },
      {
        t: 'ol',
        items: [
          'Obtain information about the personal data being processed.',
          'Request correction of inaccurate or incomplete personal information.',
          'Request updating of your personal information.',
          'Request erasure of personal information where legally permissible.',
          'Withdraw previously provided consent.',
          'Raise grievances regarding the processing of your personal information.',
          'Nominate another individual to exercise your rights in circumstances permitted by law.'
        ]
      },
      { t: 'p', text: 'To exercise these rights, please contact our Privacy Grievance Contact using the details provided below.' },
      { t: 'p', text: 'We will respond to requests within the timelines prescribed under applicable law.' },

      { t: 'h3', text: '9. Children’s Privacy' },
      { t: 'p', text: 'Our website and products are not intended to independently collect personal information from children without appropriate parental or lawful guardian involvement.' },
      { t: 'p', text: 'Where applicable law requires verifiable parental consent, we will implement appropriate measures before processing children’s personal data.' },
      { t: 'p', text: 'We do not knowingly engage in prohibited tracking, behavioural monitoring or targeted advertising directed at children.' },
      { t: 'p', text: 'If you believe that a child has provided personal information to us without appropriate authorisation, please contact us so that we can take appropriate action.' },

      { t: 'h3', text: '10. Third-Party Websites and Services' },
      { t: 'p', text: 'Our website may contain links to third-party websites, payment platforms, social media platforms or other external services.' },
      { t: 'p', text: 'TranzLife does not control the privacy practices, content or security policies of such third parties.' },
      { t: 'p', text: 'Users are encouraged to review the applicable privacy policies of third-party platforms before sharing personal information with them.' },

      { t: 'h3', text: '11. International Data Transfers' },
      { t: 'p', text: 'Where personal information is processed or stored outside India through authorised service providers or technology platforms, TranzLife will take appropriate steps to ensure that such processing complies with applicable Indian data protection laws and government restrictions.' },

      { t: 'h3', text: '12. Marketing Communications' },
      { t: 'p', text: 'With your consent, TranzLife may send communications relating to:' },
      {
        t: 'ul',
        items: [
          'New product launches.',
          'Product information and educational updates.',
          'Promotional offers.',
          'Wellness campaigns.',
          'Company announcements.',
          'Events and business opportunities.'
        ]
      },
      { t: 'p', text: 'You may opt out of marketing communications at any time by using the unsubscribe facility, where available, or by contacting us directly.' },
      { t: 'p', text: 'Opting out of marketing communications will not prevent essential transactional or service-related communications.' },

      { t: 'h3', text: '13. Data Breach and Incident Management' },
      { t: 'p', text: 'In the event of a personal data breach, TranzLife will take appropriate steps to investigate, contain and mitigate the incident.' },
      { t: 'p', text: 'Where required under applicable law, we will notify affected individuals and relevant regulatory authorities in accordance with the prescribed procedures and timelines.' },

      { t: 'h3', text: '14. Changes to this Privacy Policy' },
      { t: 'p', text: 'TranzLife reserves the right to modify or update this Privacy Policy to reflect changes in our business operations, technology, products or applicable laws.' },
      { t: 'p', text: 'Any revised policy will be published on this website with an updated revision date.' },
      { t: 'p', text: 'We encourage visitors and customers to review this page periodically.' },

      { t: 'h3', text: '15. Governing Law and Jurisdiction' },
      { t: 'p', text: 'This Privacy Policy shall be governed by and interpreted in accordance with the laws of India.' },
      { t: 'p', text: 'Any disputes arising in connection with this Privacy Policy shall be subject to the jurisdiction of the competent courts in India, subject to applicable law.' },

      { t: 'h3', text: '16. Contact Information and Grievance Redressal' },
      { t: 'p', text: 'For privacy-related questions, requests, complaints or withdrawal of consent, please contact:' },
      {
        t: 'address',
        lines: [
          [{ b: 'Privacy and Grievance Contact' }],
          ['TranzLife Biosciences'],
          ['Email: ', { a: 'info@tranzlife.in', href: 'mailto:info@tranzlife.in' }],
          ['Registered Office: TRANZ LIFE BIO SCIENCES PVT LTD'],
          ['CIN: U26600TN2026PTC190497'],
          ['6, Flat 2D, 2nd Floor, Desk No 31,'],
          ['Queenscourt, Montieth Road,'],
          ['Egmore, Chennai - 600 008'],
          ['Telephone: ', { a: '9150394443', href: 'tel:+919150394443' }]
        ]
      },
      { t: 'p', text: 'Please mention “Privacy Policy – Data Protection Request” in the subject line of your communication.' },
      { t: 'p', text: 'We will acknowledge and address grievances within the applicable statutory timelines.' },
      { t: 'sign', text: 'Where Natural Intelligence Meets Scientific Infinity.' }
    ]
  }
];
