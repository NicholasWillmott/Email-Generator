import { createSignal } from 'solid-js'

import './css/App.css'

function App() {
  const [ personality, setPersonality ] = createSignal<string>('');
  const [ additionalContext, setAdditionalContext ] = createSignal<string>('');
  const [ originalEmail, setOrginalEmail ] = createSignal<string>('');
  const [ responseEmail, setResponseEmail ] = createSignal<string>('');

  const generateEmail = async () => {
    try{
      const response = await fetch("http://localhost:3001/api/generate-email", {
        method: 'POST',
        headers: { 'Content-Type': 'application/json'},
        body: JSON.stringify({
          personality: personality(),
          additionalContext: additionalContext(),
          originalEmail: originalEmail()
        })
      });

      const data = await response.json();
      setResponseEmail(data.result);
    } catch (error) {
      console.error("Error generating email: ", error);
    }
  };

  return (
    <div style={{ padding: "40px", width: "100%", margin: "0 auto", "text-align": "left" }}>
      {/* Top row with personality */}
      <div style={{ "margin-bottom": "40px" }}>
        <label for="personality" style={{ display: "block", "margin-bottom": "15px", "font-weight": "bold", "font-size": "24px" }}>
          Personality:
        </label>
        <input
          id="personality"
          type="text"
          value={personality()}
          onInput={(e) => setPersonality(e.currentTarget.value)}
          placeholder="e.g. happy, lighthearted, formal"
          style={{ width: "100%", padding: "24px", "box-sizing": "border-box", "font-size": "20px", "border-radius": "16px", border: "2px solid #ccc" }}
        />
      </div>

      {/* Middle row with original email and response email */}
      <div style={{ display: "flex", gap: "40px", "margin-bottom": "40px" }}>
        <div style={{ flex: 1 }}>
          <label for="originalEmail" style={{ display: "block", "margin-bottom": "15px", "font-weight": "bold", "font-size": "24px" }}>
            Original Email:
          </label>
          <textarea
            id="originalEmail"
            value={originalEmail()}
            onInput={(e) => setOrginalEmail(e.currentTarget.value)}
            placeholder="Enter the email you want to respond to here..."
            style={{ width: "100%", padding: "24px", "box-sizing": "border-box", "font-size": "20px", "min-height": "600px", resize: "vertical", "border-radius": "16px", border: "2px solid #ccc" }}
          />
        </div>
        <div style={{ flex: 1 }}>
          <label for="responseEmail" style={{ display: "block", "margin-bottom": "15px", "font-weight": "bold", "font-size": "24px" }}>
            Response Email:
          </label>
          <textarea
            id="responseEmail"
            value={responseEmail()}
            onInput={(e) => setResponseEmail(e.currentTarget.value)}
            placeholder="Generated email will appear here..."
            style={{ width: "100%", padding: "24px", "box-sizing": "border-box", "font-size": "20px", "min-height": "600px", resize: "vertical", "border-radius": "16px", border: "2px solid #ccc" }}
          />
        </div>
      </div>

      {/* Bottom row with additional context */}
      <div style={{ "margin-bottom": "40px" }}>
        <label for="additionalContext" style={{ display: "block", "margin-bottom": "15px", "font-weight": "bold", "font-size": "24px" }}>
          Additional Context:
        </label>
        <input
          id="additionalContext"
          type="text"
          value={additionalContext()}
          onInput={(e) => setAdditionalContext(e.currentTarget.value)}
          placeholder="Any additional context..."
          style={{ width: "100%", padding: "24px", "box-sizing": "border-box", "font-size": "20px", "border-radius": "16px", border: "2px solid #ccc" }}
        />
      </div>

      <div>
        <button
          type="button"
          onClick={() => generateEmail()}
          style={{ padding: "24px 48px", "font-size": "22px", cursor: "pointer", "border-radius": "16px", border: "none", "background-color": "#007bff", color: "white", "font-weight": "bold" }}
        >
          Generate Email
        </button>
      </div>
    </div>
  )
}

export default App
