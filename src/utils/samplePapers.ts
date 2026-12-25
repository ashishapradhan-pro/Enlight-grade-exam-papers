export interface SampleExamBundle {
  questionFile: File;
  answerFiles: { studentName: string; file: File }[];
}

const QUESTION_PAPER_TEXT = `Midterm Assessment — Introductory Physics (Forces & Kinematics)
Total Marks: 25
Time Allowed: 45 Minutes
Instructions: Answer all 5 questions clearly. Show formulas, intermediate steps, and SI units for full credit.

Q1 [4 marks]
State Newton's Second Law of Motion both in words and as a mathematical equation, defining each symbol and its SI unit.

Q2 [6 marks]
A car starts from rest and accelerates uniformly at 3.0 m/s^2 for 6.0 seconds.
Calculate:
(a) the final velocity of the car, and
(b) the total distance traveled during these 6.0 seconds.

Q3 [5 marks]
Explain the difference between mass and weight. Include the formula relating them and state how each changes if an object is taken to the Moon (where g = 1.6 m/s^2).

Q4 [5 marks]
A 4.0 kg box is pushed across a flat floor by a horizontal force of 20 N. A kinetic friction force of 8.0 N opposes the motion. Find the net force and the acceleration of the box.

Q5 [5 marks]
Why does a passenger lurch forward when a moving bus brakes suddenly? Explain using the relevant law of motion and clearly state the role of inertia.`;

const STUDENT_1_TEXT = `Name: Ananya Patel

Q1:
Newton's Second Law says that the acceleration of an object is directly proportional to the net force acting on it and inversely proportional to its mass, in the same direction as the net force.
Equation: F_net = m * a
F_net is net force in Newtons (N), m is mass in kilograms (kg), and a is acceleration in meters per second squared (m/s^2).

Q2:
(a) Given: u = 0 m/s, a = 3.0 m/s^2, t = 6.0 s
v = u + a * t = 0 + (3.0)(6.0) = 18 m/s.
(b) s = u * t + 0.5 * a * t^2
s = 0 + 0.5 * (3.0) * (6.0)^2 = 1.5 * 36 = 54 m.

Q3:
Mass is the amount of matter in an object, measured in kilograms (kg), and it is a scalar quantity that stays constant everywhere.
Weight is the gravitational force acting on an object, measured in Newtons (N), given by W = m * g.
On the Moon, the object's mass stays exactly the same, while its weight decreases significantly because g drops from 9.8 m/s^2 to 1.6 m/s^2.

Q4:
F_net = F_applied - F_friction = 20 N - 8.0 N = 12 N.
a = F_net / m = 12 N / 4.0 kg = 3.0 m/s^2.

Q5:
When the bus brakes suddenly, the brakes apply a backward external force to the bus, slowing it down. By Newton's First Law (the law of inertia), the passenger's body tends to continue moving forward at the bus's original velocity because no direct braking force acts immediately on their upper body. The lower body stops with the seat/floor while the upper body keeps moving forward, causing the forward lurch.`;

const STUDENT_2_TEXT = `Name: Daniel Brooks

Q1:
Newton's second law states that force equals mass times acceleration: F = m * a.
F is force in Newtons and m is mass in kilograms.

Q2:
(a) v = u + a * t = 0 + 3 * 6 = 18 m/s.
(b) s = u * t + 0.5 * a * t^2 = 0 + 0.5 * 3 * 6 = 9 m. (Forgot to square t.)

Q3:
Mass is how heavy something is in kg, and weight is the force of gravity W = m * g in Newtons.
On the Moon, mass stays the same and weight gets smaller because gravity is weaker (g = 1.6 m/s^2).

Q4:
Net force = 20 - 8 = 12 N.
Acceleration = F / m = 12 / 4 = 3 m/s^2.

Q5:
The passenger moves forward because of inertia — objects in motion want to stay in motion. When the bus stops, the passenger's body keeps going forward until something like a seatbelt stops them. This is Newton's First Law.`;

const STUDENT_3_TEXT = `Name: Mei-Ling Zhou

Q1:
Force is mass times acceleration, F = ma. It means heavier objects are harder to push. Units: F in Newtons, m in kg, a in m/s^2.

Q2:
(a) v = a * t = 3.0 * 6.0 = 18 m/s.
(b) d = v * t = 18 * 6 = 108 m.

Q3:
Mass is the amount of matter (kg) and weight is force due to gravity (N), with W = mg. On the Moon, both mass and weight decrease because there is less gravity.

Q4:
F_net = 20 + 8 = 28 N.
a = 28 / 4 = 7.0 m/s^2.

Q5:
Your body has momentum and the bus suddenly stops so you fly forward because of inertia.`;

const STUDENT_4_TEXT = `Name: Liam O'Connor

Q1:
Every action has an equal and opposite reaction (F = ma).

Q2:
(a) v = 3 + 6 = 9 m/s.
(b) Did not finish.

Q3:
Mass is measured in kilograms and weight is measured in Newtons. W = m * g. Mass does not change on the Moon, only weight gets smaller.

Q4:
Net force = 20 N - 8 N = 12 N.
a = 12 / 4 = 3.0 m/s^2.

Q5:
Not attempted.`;

export function createSampleExamBundle(): SampleExamBundle {
  return {
    questionFile: new File([QUESTION_PAPER_TEXT], 'Physics_Midterm_Question_Paper.txt', {
      type: 'text/plain',
    }),
    answerFiles: [
      {
        studentName: 'Ananya Patel',
        file: new File([STUDENT_1_TEXT], 'Ananya_Patel_Answers.txt', { type: 'text/plain' }),
      },
      {
        studentName: 'Daniel Brooks',
        file: new File([STUDENT_2_TEXT], 'Daniel_Brooks_Answers.txt', { type: 'text/plain' }),
      },
      {
        studentName: 'Mei-Ling Zhou',
        file: new File([STUDENT_3_TEXT], 'Mei_Ling_Zhou_Answers.txt', { type: 'text/plain' }),
      },
      {
        studentName: "Liam O'Connor",
        file: new File([STUDENT_4_TEXT], 'Liam_OConnor_Answers.txt', { type: 'text/plain' }),
      },
    ],
  };
}
