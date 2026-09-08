from pydantic import BaseModel

class Product(BaseModel):
    name: str
    price: float
    aliases: list[str] = []

    def match_terms(self) -> list[str]:
        return [self.name.lower()] + [a.lower() for a in self.aliases]
