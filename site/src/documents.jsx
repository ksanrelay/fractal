// The legal documents of this site. They describe what the site, the lab and the program do
// today, so change them together with the code.

import { FIRM, LICENSE, REPO } from './links.js'

const contact = <a href={`${FIRM}/contact`}>contact page of Ksan Relay</a>
const license = <a href={LICENSE}>MIT license</a>

export const DOCUMENTS = {
  privacy: {
    title: 'Privacy policy',
    intro:
      'Fractal does its work on your own machine. It has no accounts, no forms and no analytics. This page explains the little data that is still involved.',
    sections: [
      [
        'What stays with you',
        <ul>
          <li>The lab runs inside your browser. Your equations, settings and results are not sent to Ksan Relay or to anyone else.</li>
          <li>Pictures, data files and experiment files are made in your browser and saved to your own device.</li>
          <li>The program you install serves the lab to your own computer only. It collects nothing and reports nothing.</li>
        </ul>,
      ],
      [
        'Links you share',
        <p>
          <strong>Copy link</strong> puts your settings into the address, and your equations too if you wrote your own.
          They come after the <code>#</code> sign, a part that browsers do not send to the server. Anyone who receives
          the link can read them.
        </p>,
      ],
      [
        'Hosting logs',
        <p>
          This site is served by a hosting provider, currently Vercel. Like most web hosts, it processes technical data
          when you open a page, such as your IP address, browser type, the page, the page you came from, and the time.
          This is used to deliver the site, keep it secure and find faults. The provider keeps it according to its own
          policies.
        </p>,
      ],
      [
        'Cookies and storage',
        <p>
          The site and the lab set no cookies and store nothing in your browser. The browser may keep copies of files to
          load them faster, as it does for every site. Fonts, scripts and the engine come from this site itself.
        </p>,
      ],
      [
        'Other services',
        <p>
          The source code, downloads and language guide are on GitHub. Other links lead to LinkedIn and to the main
          site of Ksan Relay. Each of them has its own privacy policy.
        </p>,
      ],
      [
        'If you write to us',
        <p>
          If you email Ksan Relay, your address and message are used only to read and answer it. They are kept only as
          long as that takes, or as the law requires. Issues and comments on GitHub are public.
        </p>,
      ],
      [
        'Your rights',
        <p>
          Depending on where you live, you may have the right to see, correct or delete personal data about you, or to
          object to its use. To ask for this, use the {contact}.
        </p>,
      ],
      [
        'Changes',
        <p>
          If Fractal starts to process more data, this page will be updated before that happens. The date at the top
          shows the latest version.
        </p>,
      ],
    ],
  },
  terms: {
    title: 'Terms of use',
    intro:
      'These terms cover this website and the lab on it. By using them you agree to these terms. If you do not agree, please do not use the site.',
    sections: [
      [
        'The software has its own license',
        <p>
          The code of Fractal is open source under the {license}. You may use, change and share it, also in commercial
          work, as that license allows. Where these terms and the license differ about the code, the license applies.
        </p>,
      ],
      [
        'Your work is yours',
        <p>
          Ksan Relay claims no rights to the equations you write or to the pictures, data and files you make with
          Fractal. A mention is welcome but not required.
        </p>,
      ],
      [
        'Name and marks',
        <p>
          The names Fractal and Ksan Relay and their logos identify this project and the firm. The license covers the
          code, not the use of these names or logos to suggest that Ksan Relay made or supports something it did not.
        </p>,
      ],
      [
        'Acceptable use',
        <>
          <p>You agree not to:</p>
          <ul>
            <li>use the site in a way that breaks the law;</li>
            <li>attack, overload or try to get unauthorised access to the site or its hosting;</li>
            <li>use the site to spread malicious code.</li>
          </ul>
        </>,
      ],
      [
        'No advice',
        <p>
          Fractal is a tool for research and learning. Nothing on this site is investment, financial, legal or tax
          advice. The <a href="/disclaimer/">disclaimer</a> is part of these terms.
        </p>,
      ],
      [
        'No warranty',
        <p>
          The site and the lab are provided “as is” and “as available”. Ksan Relay does not promise that they are
          correct, complete, free of errors, always available or suitable for a particular purpose. They may change or
          close at any time.
        </p>,
      ],
      [
        'Liability',
        <p>
          As far as the law allows, Ksan Relay is not liable for loss or damage that results from using or relying on
          the site, the lab or their results. This includes trading losses, lost profit, lost data and indirect loss.
          Nothing in these terms limits liability that cannot be limited by law.
        </p>,
      ],
      [
        'Changes and questions',
        <p>
          Ksan Relay may update these terms. The date at the top shows the latest version. For questions, use the{' '}
          {contact}.
        </p>,
      ],
    ],
  },
  disclaimer: {
    title: 'Disclaimer',
    intro: 'What Fractal can tell you, and what it cannot.',
    sections: [
      [
        'Results are approximate',
        <>
          <p>
            Fractal solves equations step by step, with numbers of limited precision. In a chaotic system tiny errors
            grow quickly, so a long orbit shows typical behaviour and does not predict an exact position.
          </p>
          <p>
            Lyapunov exponents, dimensions and the words that describe a system are estimates from runs of limited
            length. They depend on the solver, the step and the starting point, and they can be wrong.
          </p>
        </>,
      ],
      [
        'Check before you rely on it',
        <p>
          Verify results independently before you publish them or base a decision on them. Fractal is not made for
          systems where a wrong result could cause injury or damage.
        </p>,
      ],
      [
        'Not investment advice',
        <p>
          Nothing on this site or in the software is investment advice, a recommendation, or an offer to buy or sell any
          security or financial product. The systems in Fractal are examples from physics and mathematics. They are not
          models of a market.
        </p>,
      ],
      [
        'About Ksan Relay',
        <p>
          Ksan Relay is an independent quantitative finance firm. It trades only its own capital. It does not accept or
          manage money for others, and it does not offer brokerage, advisory or fund-management services. Using Fractal
          or writing to Ksan Relay does not create a client relationship.
        </p>,
      ],
      [
        'Found a mistake?',
        <p>
          Please report it on <a href={`${REPO}/issues`}>GitHub</a>, with the experiment file if you can.
        </p>,
      ],
    ],
  },
}
