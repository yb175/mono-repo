import Image, { type ImageProps } from "next/image";
import {prisma} from "@repo/db"

type Props = Omit<ImageProps, "src"> & {
  srcLight: string;
  srcDark: string;
};

const ThemeImage = (props: Props) => {
  const { srcLight, srcDark, ...rest } = props;

  return (
    <>
      <Image {...rest} src={srcLight} className="imgLight" />
      <Image {...rest} src={srcDark} className="imgDark" />
    </>
  );
};

export default async function Home() {
  const user = await prisma.user.findFirst();
  return (
    <div>
      <h1>Welcome to the Web App</h1>
      <p>First user in the database: {user ? user.name : "No users found"}</p>
      <p>Email: {user ? user.email : "N/A"}</p>
    </div>
  );
}
