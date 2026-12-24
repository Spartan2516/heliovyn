import type { Units } from '../rooms/units';
import { Dialog, Segmented } from '../ui/controls';
import { useStudio } from './state';

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const { units, setUnits } = useStudio();
  return (
    <Dialog title="Help and settings" onClose={onClose}>
      <section className="row">
        <h3>Measurements</h3>
        <Segmented<Units>
          label="Measurements"
          value={units}
          options={[
            { value: 'metric', label: 'Metres' },
            { value: 'imperial', label: 'Feet and inches' },
          ]}
          onChange={setUnits}
        />
      </section>
      <section className="prose">
        <h3>How to use it</h3>
        <p>
          Draw your room under Room, and set which way its top wall faces. Phone compasses show true
          north if you turn that on in their settings. Sunlight shows where direct sun lands through
          the day. Placement compares positions for one piece of furniture against the hours you
          care about.
        </p>
        <h3>Keyboard</h3>
        <p>
          Tab moves between windows and furniture on the plan. Arrow keys move the selected item,
          and Shift moves it further. R turns furniture, Delete removes an item, Ctrl+Z undoes. Hold
          Alt while dragging to turn off snapping.
        </p>
        <h3>What it calculates</h3>
        <p>
          The sun’s position comes from published astronomical equations. For each point in the
          room, Heliovyn checks whether a straight line to the sun passes through a window, and adds
          up the time that it does.
        </p>
        <h3>What it does not know</h3>
        <ul>
          <li>Weather. Results are for a clear sky, so real days will usually have less sun.</li>
          <li>Daylight that is reflected or scattered. Shaded places may still be bright.</li>
          <li>
            Buildings, trees, balconies and curtains, apart from the simple “sun hidden below” angle
            you can set for each window.
          </li>
          <li>Shadows cast by furniture, and rooms that are not rectangular.</li>
          <li>Temperature, screen glare or whether a plant will thrive.</li>
        </ul>
        <h3>Privacy</h3>
        <p>
          Rooms stay in this browser. There are no accounts, no tracking and no requests to other
          sites.
        </p>
        <p>
          Heliovyn 0.1.0 is open source under the MIT License.{' '}
          <a href="https://github.com/Spartan2516/heliovyn">View the code</a>,{' '}
          <a href="./licenses.txt">third-party licenses</a>. Made by{' '}
          <a href="https://yashpatel.me">Yash Patel</a>.
        </p>
      </section>
    </Dialog>
  );
}
