import os
import json


def suggest_and_prioritize(title: str, description: str) -> dict:
    api_key = os.getenv("OPENAI_API_KEY", "")

    if api_key:
        try:
            from openai import OpenAI
            client = OpenAI(api_key=api_key)
            prompt = f"""
Analyse cette tâche et réponds UNIQUEMENT en JSON valide sans markdown.
Tâche : "{title}"
Description : "{description}"
Format exact :
{{
  "priority": <1 (faible), 2 (moyenne) ou 3 (urgente)>,
  "suggestion": "<conseil concis et spécifique pour accomplir cette tâche>"
}}
"""
            response = client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=[{"role": "user", "content": prompt}],
                max_tokens=150,
                temperature=0.7,
            )
            content = response.choices[0].message.content.strip()
            return json.loads(content)
        except Exception as e:
            print(f"OpenAI error: {e}")

    # Analyse locale intelligente basée sur les mots-clés
    text = (title + " " + description).lower()

    # Détection priorité urgente
    urgent_kw = ["urgent", "critique", "asap", "immédiat", "deadline", "aujourd'hui",
                 "ce soir", "demain matin", "bloquant", "important", "prioritaire"]
    low_kw    = ["plus tard", "optionnel", "éventuellement", "idée", "quand possible",
                 "pas pressé", "basse priorité"]

    if any(k in text for k in urgent_kw):
        priority = 3
    elif any(k in text for k in low_kw):
        priority = 1
    else:
        priority = 2

    # Suggestion spécifique selon le type de tâche
    suggestions = {
        # Développement
        "code":       "Commencez par définir les cas d'usage, puis implémentez par petites itérations testables.",
        "bug":        "Reproduisez le bug d'abord, ajoutez un test qui échoue, puis corrigez.",
        "test":       "Définissez les critères de succès avant d'écrire les tests.",
        "api":        "Documentez l'interface avant l'implémentation — contrat d'abord, code ensuite.",
        "base de données": "Créez d'abord le schéma et validez les relations avant de coder.",
        "frontend":   "Commencez par le composant le plus simple, testez sur mobile d'abord.",
        "backend":    "Définissez les endpoints et les modèles de données en premier.",
        # Réunions
        "réunion":    "Préparez un ordre du jour en 3 points max et envoyez-le 30 min avant.",
        "meeting":    "Définissez l'objectif de la réunion et le décideur final en amont.",
        "présentation": "Structurez en 3 parties : contexte, solution, prochaines étapes.",
        "client":     "Préparez 2-3 questions clés et anticipez les objections possibles.",
        # Documents
        "rapport":    "Commencez par l'executive summary, le reste suivra naturellement.",
        "email":      "Rédigez l'objet en dernier — il résumera mieux votre message.",
        "document":   "Créez d'abord le plan détaillé avant de rédiger le contenu.",
        "contrat":    "Listez les points non négociables avant d'ouvrir la discussion.",
        # Apprentissage
        "apprendre":  "Technique Pomodoro : 25 min de concentration, 5 min de pause.",
        "cours":      "Résumez chaque session en 3 points clés dans les 10 min qui suivent.",
        "formation":  "Pratiquez immédiatement après chaque notion — la répétition espacée aide.",
        "lire":       "Prenez des notes actives : reformulez dans vos propres mots.",
        # Gestion
        "planifier":  "Listez toutes les sous-tâches, estimez chacune, puis priorisez.",
        "organiser":  "Commencez par ce qui est urgent ET important, déléguez le reste.",
        "réviser":    "Utilisez la méthode active : testez-vous plutôt que de relire.",
        "analyser":   "Définissez d'abord la question à laquelle vous voulez répondre.",
        # Personnel
        "sport":      "Préparez vos affaires la veille pour éliminer les frictions du matin.",
        "médecin":    "Notez vos symptômes et questions avant le rendez-vous.",
        "acheter":    "Vérifiez d'abord votre stock et comparez 2-3 options avant d'acheter.",
    }

    # Chercher une correspondance
    suggestion = ""
    for keyword, advice in suggestions.items():
        if keyword in text:
            suggestion = advice
            break

    # Suggestion générique améliorée si aucune correspondance
    if not suggestion:
        if priority == 3:
            suggestion = f"Tâche urgente : bloquez du temps dans votre agenda maintenant et retirez toute distraction."
        elif priority == 1:
            suggestion = f"Planifiez cette tâche dans un créneau de faible énergie et définissez une durée maximum."
        else:
            suggestion = f"Découpez '{title}' en 2-3 étapes concrètes et fixez une heure de début précise."

    return {"priority": priority, "suggestion": suggestion}