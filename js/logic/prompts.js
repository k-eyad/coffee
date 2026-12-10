import { diffDays } from '../dates.js';

// Built-in prompts for the daily 5-minute writing (SPEC §6.4): short, answerable in a few sentences,
// many about studying computer science. The prompt of the day walks through the whole list in a
// mixed order (STEP shares no factor with the list length), so nothing repeats for 64 days.

export const PROMPTS = [
  'Explain a queue in three sentences.',
  'What did you learn today?',
  'What is the difference between a stack and a queue?',
  'Describe your study plan for this week.',
  'Explain recursion to a friend who has never programmed.',
  'What is the hardest subject this semester, and why?',
  'Describe how a linked list stores its data.',
  'Write about a goal you want to reach this year.',
  'What does Big-O notation tell us about an algorithm?',
  'Describe your perfect study day.',
  'Describe a bug you fixed and how you found it.',
  'What helps you focus, and what distracts you?',
  'Explain what a variable is to a ten-year-old.',
  'Describe your university in five sentences.',
  'What is an array, and when would you use one?',
  'Write about a teacher who helped you.',
  'Describe how binary search works.',
  'What would you do with one free day?',
  'Why is version control (Git) useful?',
  'Describe a problem you solved this week.',
  'Explain the difference between HTML and CSS.',
  'What does success mean to you?',
  'What happens when you type a web address into a browser?',
  'Write about a book, video or course that taught you something.',
  'Describe a class and an object in object-oriented programming.',
  'Describe your city to someone who has never visited it.',
  'What is inheritance? Give a simple example.',
  'What are three things you are grateful for today?',
  'Explain what a function is and why we use functions.',
  'What advice would you give a first-year student?',
  'Describe how a computer stores numbers in binary.',
  'Describe a mistake you made and what you learned from it.',
  'What does the CPU do?',
  'Where do you see yourself in five years?',
  'Explain the difference between RAM and storage.',
  'Write about your morning routine.',
  'What is a hash table, and why is it fast?',
  'Why do you want to improve your English?',
  'Describe a tree data structure in your own words.',
  'Describe a skill you want to learn and how you will learn it.',
  'What is the difference between compiling and interpreting code?',
  'Write a short email asking a professor a question.',
  'Explain what an operating system does.',
  'Summarize a lecture you attended this week.',
  'Describe the steps you take when you debug a program.',
  'Describe what you did last weekend.',
  'What is an algorithm? Give an everyday example.',
  'What would you change about how you study?',
  'Why do programmers write comments in their code?',
  'Describe a website you like and how you think it was built.',
  'Compare a for loop and a while loop.',
  'Explain why numerical methods give approximate answers.',
  'Explain what an IP address is.',
  'Describe a program you would like to build, and why.',
  'What makes code easy to read?',
  'Explain the difference between a bit and a byte.',
  'Describe a sorting algorithm you know.',
  'What did you learn in your Data Structures lecture this week?',
  'What is your favorite programming language, and why?',
  'Why do developers use the command line?',
  'Explain what "open source" means.',
  'What is cybersecurity, and why does it matter?',
  'Explain what a pointer or a reference is.',
  'How would you test a function that adds two numbers?',
];

export const STEP = 23;
const EPOCH = '2026-01-01';

const mod = (n, m) => ((n % m) + m) % m;

// The day's prompt; offset > 0 is «موضوع آخر» (the next prompts in the same order).
export function promptFor(day, offset = 0, prompts = PROMPTS) {
  const n = prompts.length;
  const position = mod(diffDays(EPOCH, day) + offset, n);
  return prompts[mod(position * STEP, n)];
}
