import { useId, useState } from 'react';
import logo from '../../assets/home/shield.svg';
import './presentation.css';

const glyphs = {
  search: 'M15.5 15.5 22 22M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  tune: 'M3 5h9m4 0h5M3 12h4m4 0h10M3 19h12m4 0h2M12 5a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM7 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm8 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z',
  calendar: 'M8 3v4m8-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3 9h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01',
  design: 'M12 2a10 10 0 0 0 0 20h1a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H18a4 4 0 0 0 4-4A10 10 0 0 0 12 2ZM7 12h.01M9 7h.01M15 7h.01M18 11h.01',
  code: 'm7 6-5 6 5 6m10-12 5 6-5 6m-3-15-4 18',
  database: 'M21 6c0 2.2-4 4-9 4S3 8.2 3 6s4-4 9-4 9 1.8 9 4ZM3 6v12c0 2.2 4 4 9 4s9-1.8 9-4V6M3 12c0 2.2 4 4 9 4s9-1.8 9-4',
  confirm: 'm7 12 3 3 7-7m5 4a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  wallet: 'M3 8h18M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM7 15h2',
} as const;

type Glyph = keyof typeof glyphs;
function Icon({ glyph }: { glyph: Glyph }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyphs[glyph]} /></svg>;
}

const benefits = [
  { icon: 'search', title: 'Автоматический поиск', text: 'Находим регулярные списания в истории операций.' },
  { icon: 'tune', title: 'Удобное управление', text: 'Подтверждайте, скрывайте и возвращайте подписки.' },
  { icon: 'calendar', title: 'Прогноз расходов', text: 'Смотрите фактические и ожидаемые списания.' },
] satisfies { icon: Glyph; title: string; text: string }[];

const sections = [
  {
    title: 'Design', icon: 'design', subtitle: 'Дизайн-система, UX и анимации',
    topics: [
      ['Дизайн-система', 'Общие компоненты, цветовые роли и типографика Onest и Inter.'],
      ['Сценарии', 'От демо-входа до находок, подтверждения и календаря.'],
      ['Движение', 'Вступление, импорт, анализ и каскад публикации.'],
      ['Темы', 'Четыре палитры, Standard и Lite.'],
    ],
    link: ['Открыть файл Figma', 'https://www.figma.com/design/fqzxBUJ4skvFduQAxV2yQt'],
  },
  {
    title: 'Frontend', icon: 'code', subtitle: 'Архитектура и реализация приложения',
    topics: [
      ['Интерфейс', 'React, TypeScript, Vite и Mantine.'],
      ['Навигация', 'React Router связывает вкладки, детали и архив.'],
      ['Данные', 'TanStack Query управляет запросами и обновлением витрины.'],
      ['Офлайн', 'Один сохранённый месяц календаря доступен для просмотра.'],
    ],
  },
  {
    title: 'Backend', icon: 'database', subtitle: 'API, обработка данных и серверная логика',
    topics: [
      ['Контракт', 'FastAPI и OpenAPI описывают сессии, задачи и действия.'],
      ['Обработка', 'Worker импортирует операции, анализирует регулярность и публикует результаты.'],
      ['Хранение', 'PostgreSQL хранит операции и решения. Redis будит worker.'],
      ['Календарь', 'Сервер рассчитывает прогноз и подводит итоги за месяц.'],
    ],
    link: ['Посмотреть контракт OpenAPI', 'https://github.com/FL3X3R3000/t-subscriptions/blob/013d935/docs/openapi.json'],
  },
] satisfies { title: string; icon: Glyph; subtitle: string; topics: string[][]; link?: string[] }[];

const steps = [
  { icon: 'search', title: 'Находим', text: 'Обнаруживаем регулярные списания.' },
  { icon: 'confirm', title: 'Подтверждаем', text: 'Пользователь проверяет находки.' },
  { icon: 'wallet', title: 'Управляем', text: 'Работаем с подтверждёнными подписками.' },
  { icon: 'calendar', title: 'Планируем', text: 'Смотрим расходы и ожидаемые платежи.' },
] satisfies { icon: Glyph; title: string; text: string }[];

export function PresentationHeader() {
  return <header className="presentation-header presentation-desktop">
    <div className="presentation-identity"><img src={logo} alt="" /><strong>Т-Подписки</strong><span>Презентация проекта</span></div>
  </header>;
}

export function PresentationProduct() {
  return <aside className="presentation-product presentation-desktop" aria-labelledby="product-heading">
    <h1 id="product-heading">Все подписки <span>под контролем</span></h1>
    <p className="presentation-lead">Т-Подписки находят регулярные платежи и помогают держать расходы в порядке.</p>
    <ul className="presentation-benefits">
      {benefits.map(benefit => <li key={benefit.title}>
        <span className="presentation-icon"><Icon glyph={benefit.icon} /></span>
        <div><h2>{benefit.title}</h2><p>{benefit.text}</p></div>
      </li>)}
    </ul>
  </aside>;
}

export function PresentationExplore() {
  const [active, setActive] = useState<string | null>('Design');
  const id = useId();
  return <aside className="presentation-explore presentation-desktop" aria-labelledby="explore-heading">
    <h2 id="explore-heading">Исследуйте проект</h2>
    <p className="presentation-lead">Устройство продукта изнутри</p>
    <div className="presentation-accordion">
      {sections.map(section => {
        const open = active === section.title;
        const key = `${id}-${section.title}`;
        return <section className="presentation-section" data-open={open} key={section.title}>
          <h3>
            <button type="button" className="presentation-toggle" id={key} aria-expanded={open} aria-controls={`${key}-panel`} onClick={() => setActive(open ? null : section.title)}>
              <span className="presentation-icon"><Icon glyph={section.icon} /></span>
              <span><strong>{section.title}</strong><small>{section.subtitle}</small></span>
              <span className="presentation-chevron" aria-hidden="true" />
            </button>
          </h3>
          <div className="presentation-expansion" id={`${key}-panel`} role="region" aria-labelledby={key} inert={!open}>
            <div className="presentation-expansion-inner">
              <dl className="presentation-topics">
                {section.topics.map(([title, value]) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
              </dl>
              {'link' in section && section.link && <a className="presentation-source" href={section.link[1]} target="_blank" rel="noreferrer">{section.link[0]} <span aria-hidden="true">↗</span></a>}
            </div>
          </div>
        </section>;
      })}
    </div>
  </aside>;
}

export function PresentationSteps() {
  return <section className="presentation-flow presentation-desktop" aria-labelledby="flow-heading">
    <h2 id="flow-heading">Как работают<br />Т-Подписки</h2>
    <ol>
      {steps.map((step, index) => <li key={step.title}>
        <Icon glyph={step.icon} />
        <div><h3><span>0{index + 1}.</span> {step.title}</h3><p>{step.text}</p></div>
      </li>)}
    </ol>
  </section>;
}
